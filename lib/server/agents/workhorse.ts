import { generateStructuredAgentOutput, logAgentDiagnostic } from '../gemini'
import type { BudgetResult } from '../budget-engine'
import type { EventInput } from '../types'
import type {
  AgentMode,
  MastermindStrategy,
  ReviewIssue,
  WorkhorseExecution,
} from './types'
import { executionSchema } from './types'
import type { AgentRun } from './mastermind'
import {
  normalizeExecutionForEvent,
  validateExecutionForStrategy as validateExecution,
} from './plan-constraints'

const instructions = `You are Workhorse, the event execution agent. Use the supplied Mastermind strategy as the source of truth. Produce a complete actionable task list and ordered schedule with responsible owners, deadlines, priorities, and dependencies. Include every strategy task and preserve event date and budget constraints. The budget breakdown in the input was calculated by deterministic TypeScript: do not recalculate or invent monetary amounts. If revision feedback is supplied, change the existing execution plan to address it. Return only JSON matching the supplied execution schema.`

export type WorkhorseOptions = {
  useGemini?: boolean
  previous?: WorkhorseExecution
  feedback?: ReviewIssue[]
  budget: BudgetResult
}

function orderByDependencies(strategy: MastermindStrategy) {
  const pending = [...strategy.tasks]
  const ordered: typeof pending = []
  const done = new Set<string>()
  while (pending.length) {
    const index = pending.findIndex(task => task.dependsOn.every(id => done.has(id)))
    if (index < 0) {
      ordered.push(...pending)
      break
    }
    const [task] = pending.splice(index, 1)
    ordered.push(task)
    done.add(task.id)
  }
  return ordered
}

export function buildFallbackExecution(strategy: MastermindStrategy): WorkhorseExecution {
  const ordered = orderByDependencies(strategy)
  const tasks = ordered.map(task => ({
    id: task.id,
    name: task.name,
    owner: task.owner,
    deadline: task.deadline,
    priority: task.priority,
    status: 'Not started',
    dependsOn: task.dependsOn,
  }))

  return {
    tasks,
    timeline: ordered.map(task => ({
      time: task.deadline,
      taskId: task.id,
      task: task.name,
      owner: task.owner,
      status: 'Scheduled',
    })),
    backupArrangements: [
      'Confirm a secondary vendor contact for essential services.',
      'Keep an indoor or alternate-venue option available where applicable.',
    ],
  }
}

export function validateExecutionForStrategy(
  execution: WorkhorseExecution,
  strategy: MastermindStrategy,
  eventDate: string,
): boolean {
  return validateExecution(execution, strategy, eventDate)
}

function dateBeforeEvent(eventDate: string, days: number): string {
  const eventTime = new Date(`${eventDate}T00:00:00.000Z`).getTime()
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  return new Date(Math.max(today.getTime(), eventTime - days * 86_400_000)).toISOString().slice(0, 10)
}

export function applyWorkhorseFeedback(
  execution: WorkhorseExecution,
  strategy: MastermindStrategy,
  eventDate: string,
  feedback: ReviewIssue[],
): { execution: WorkhorseExecution; corrections: string[] } {
  const revised = structuredClone(execution)
  const corrections: string[] = []

  for (const issue of feedback) {
    if (issue.code === 'strategy_coverage' || issue.code === 'dependency_missing') {
      const sourceTask = strategy.tasks.find(task => task.id === issue.targetTaskId)
      if (sourceTask && !revised.tasks.some(task => task.id === sourceTask.id)) {
        revised.tasks.push({
          id: sourceTask.id,
          name: sourceTask.name,
          owner: sourceTask.owner,
          deadline: sourceTask.deadline,
          priority: sourceTask.priority,
          status: 'Added after critic feedback',
          dependsOn: sourceTask.dependsOn,
        })
        revised.timeline.push({
          time: sourceTask.deadline,
          taskId: sourceTask.id,
          task: sourceTask.name,
          owner: sourceTask.owner,
          status: 'Added after critic feedback',
        })
        corrections.push(`Restored missing strategy task "${sourceTask.name}".`)
      }
    }

    if (issue.code === 'dependency_missing' && issue.targetTaskId && issue.requiredTaskId) {
      const task = revised.tasks.find(item => item.id === issue.targetTaskId)
      if (task && !task.dependsOn.includes(issue.requiredTaskId)) {
        task.dependsOn.push(issue.requiredTaskId)
        corrections.push(`Added dependency ${issue.requiredTaskId} before ${issue.targetTaskId}.`)
      }
    }

    if (issue.code === 'dependency_order') {
      const sorted = orderByDependencies({
        ...strategy,
        tasks: revised.tasks.map(task => ({
          ...task,
          resources: strategy.tasks.find(item => item.id === task.id)?.resources ?? [],
        })),
      })
      const position = new Map(sorted.map((task, index) => [task.id, index]))
      revised.timeline.sort((a, b) => (position.get(a.taskId) ?? Infinity) - (position.get(b.taskId) ?? Infinity))
      corrections.push('Reordered scheduled work to follow the task dependencies.')
    }

    if (issue.code === 'deadline_invalid') {
      const task = revised.tasks.find(item => item.id === issue.targetTaskId)
      if (task) {
        task.deadline = dateBeforeEvent(eventDate, 1)
        const timelineItem = revised.timeline.find(item => item.taskId === task.id)
        if (timelineItem) timelineItem.time = task.deadline
        corrections.push(`Moved "${task.name}" deadline before the event date.`)
      }
    }

    if (issue.code === 'backup_missing' && !revised.backupArrangements.some(item => /backup|alternate|secondary/i.test(item))) {
      revised.backupArrangements.push(issue.correction)
      corrections.push('Added the critic-requested backup arrangement.')
    }

    if (issue.code === 'schedule_buffer_missing' || issue.code === 'schedule_risk') {
      const bufferTask = strategy.tasks.find(task => task.id === 'buffer')
      if (bufferTask && !revised.tasks.some(task => task.id === bufferTask.id)) {
        revised.tasks.push({
          id: bufferTask.id,
          name: bufferTask.name,
          owner: bufferTask.owner,
          deadline: bufferTask.deadline,
          priority: bufferTask.priority,
          status: 'Added after critic feedback',
          dependsOn: bufferTask.dependsOn,
        })
        revised.timeline.push({
          time: bufferTask.deadline,
          taskId: bufferTask.id,
          task: bufferTask.name,
          owner: bufferTask.owner,
          status: 'Added after critic feedback',
        })
        corrections.push('Added a schedule-buffer task before event day.')
      } else if (issue.code === 'schedule_risk' && !revised.tasks.some(task => task.id === 'critic-buffer')) {
        const dependency = revised.tasks.find(task => task.id === 'run-of-show')
        const bufferName = 'Add a recovery buffer before guest arrival'
        const deadline = dateBeforeEvent(eventDate, 1)
        revised.tasks.push({
          id: 'critic-buffer',
          name: bufferName,
          owner: 'Operations lead',
          deadline,
          priority: 'High',
          status: 'Added after critic feedback',
          dependsOn: dependency ? [dependency.id] : [],
        })
        revised.timeline.push({
          time: deadline,
          taskId: 'critic-buffer',
          task: bufferName,
          owner: 'Operations lead',
          status: 'Added after critic feedback',
        })
        corrections.push('Added an additional recovery buffer to address simulated schedule risk.')
      } else if (bufferTask) {
        corrections.push('Retained the strategy task that protects schedule slack.')
      }
    }

    if (issue.code === 'budget_risk' || issue.code === 'contingency_low') {
      corrections.push('Reduced discretionary category allocations through the deterministic budget engine.')
    }

    if (issue.code === 'other') {
      const id = 'critic-review-check'
      if (!revised.tasks.some(task => task.id === id)) {
        const deadline = dateBeforeEvent(eventDate, 1)
        revised.tasks.push({
          id,
          name: issue.correction.slice(0, 180),
          owner: 'Event lead',
          deadline,
          priority: 'High',
          status: 'Added after critic feedback',
          dependsOn: [],
        })
        revised.timeline.push({
          time: deadline,
          taskId: id,
          task: issue.correction.slice(0, 180),
          owner: 'Event lead',
          status: 'Added after critic feedback',
        })
        corrections.push('Added an explicit review checkpoint for the critic’s unclassified finding.')
      }
    }
  }

  const sortedTasks = orderByDependencies({
    ...strategy,
    tasks: revised.tasks.map(task => ({
      ...task,
      resources: strategy.tasks.find(item => item.id === task.id)?.resources ?? [],
    })),
  })
  const position = new Map(sortedTasks.map((task, index) => [task.id, index]))
  revised.timeline.sort((a, b) => (position.get(a.taskId) ?? Infinity) - (position.get(b.taskId) ?? Infinity))
  return { execution: revised, corrections: [...new Set(corrections)] }
}

export async function runWorkhorse(
  input: EventInput,
  strategy: MastermindStrategy,
  options: WorkhorseOptions,
): Promise<AgentRun<WorkhorseExecution> & { corrections: string[] }> {
  const generated = await generateStructuredAgentOutput(
    'Workhorse',
    instructions,
    {
      event: input,
      mastermindStrategy: strategy,
      deterministicBudget: options.budget,
      previousExecution: options.previous ?? null,
      revisionFeedback: options.feedback ?? [],
    },
    executionSchema,
    options.useGemini !== false,
  )

  const proposed = generated ?? buildFallbackExecution(strategy)
  const normalizedProposed = normalizeExecutionForEvent(proposed, strategy, input)
  const proposedValid = validateExecutionForStrategy(normalizedProposed, strategy, input.eventDate)
  if (generated && !proposedValid) {
    logAgentDiagnostic({
      agent: 'Workhorse',
      category: 'semantic_validation_failed',
      providerStatus: null,
      responseReceived: true,
      jsonParsingFailed: false,
      schemaValidationFailed: false,
      timeoutOccurred: false,
    })
  }
  const usable = proposedValid ? normalizedProposed : normalizeExecutionForEvent(buildFallbackExecution(strategy), strategy, input)
  const applied = options.feedback?.length
    ? applyWorkhorseFeedback(usable, strategy, input.eventDate, options.feedback)
    : { execution: usable, corrections: [] }
  const normalizedExecution = normalizeExecutionForEvent(applied.execution, strategy, input)
  const valid = executionSchema.safeParse(normalizedExecution)

  if (!valid.success || !validateExecutionForStrategy(valid.data, strategy, input.eventDate)) {
    if (generated) {
      logAgentDiagnostic({
        agent: 'Workhorse',
        category: valid.success ? 'semantic_validation_failed' : 'schema_validation_failed',
        providerStatus: null,
        responseReceived: true,
        jsonParsingFailed: false,
        schemaValidationFailed: !valid.success,
        timeoutOccurred: false,
      })
    }
    return {
      output: buildFallbackExecution(strategy),
      mode: 'fallback',
      corrections: applied.corrections,
    }
  }
  return {
    output: valid.data,
    mode: generated && proposedValid ? 'live' : 'fallback',
    corrections: applied.corrections,
  }
}
