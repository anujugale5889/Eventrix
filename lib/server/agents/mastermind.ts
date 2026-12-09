import { generateStructuredAgentOutput, logAgentDiagnostic } from '../gemini'
import type { EventInput } from '../types'
import type { AgentMode, MastermindStrategy, ReviewIssue } from './types'
import { strategySchema } from './types'
import { normalizeStrategyForEvent, validateStrategyForEvent as validateStrategy } from './plan-constraints'

const instructions = `You are Mastermind, the event strategy agent. Break the supplied event constraints into concrete phases and a dependency-aware task graph. Assign owners, priorities, realistic dates no later than the event date, resource needs, assumptions, and risks. Preserve the user's budget and date constraints. Do not calculate monetary allocations. Return only JSON matching the supplied strategy schema. If feedback is provided, revise the prior strategy to address it while preserving constraints.`

export type AgentRun<T> = { output: T; mode: AgentMode }

export type MastermindOptions = {
  useGemini?: boolean
  previous?: MastermindStrategy
  feedback?: ReviewIssue[]
}

const fallbackTasks = [
  { id: 'scope', name: 'Confirm event scope, capacity, and success criteria', owner: 'Event lead', priority: 'Critical' as const, daysBefore: 30, dependsOn: [], resources: ['Event brief'] },
  { id: 'venue', name: 'Confirm venue capacity, access, and required permissions', owner: 'Venue lead', priority: 'High' as const, daysBefore: 28, dependsOn: ['scope'], resources: ['Venue checklist'] },
  { id: 'vendors', name: 'Confirm core vendors and a backup contact', owner: 'Vendor lead', priority: 'High' as const, daysBefore: 21, dependsOn: ['venue'], resources: ['Vendor checklist', 'Backup contact'] },
  { id: 'guest-plan', name: 'Set registration, invitations, and attendance tracking', owner: 'Guest coordinator', priority: 'High' as const, daysBefore: 18, dependsOn: ['scope'], resources: ['Guest list'] },
  { id: 'catering', name: 'Confirm catering quantities and dietary requirements', owner: 'Catering lead', priority: 'High' as const, daysBefore: 10, dependsOn: ['venue', 'guest-plan'], resources: ['Guest-count estimate'] },
  { id: 'run-of-show', name: 'Finalize event-day run of show and staffing', owner: 'Operations lead', priority: 'High' as const, daysBefore: 7, dependsOn: ['vendors', 'guest-plan', 'catering'], resources: ['Run-of-show template'] },
  { id: 'buffer', name: 'Protect setup and guest-arrival schedule with a time buffer', owner: 'Operations lead', priority: 'Medium' as const, daysBefore: 3, dependsOn: ['run-of-show'], resources: ['Event-day schedule'] },
  { id: 'rehearsal', name: 'Run final rehearsal and contingency check', owner: 'Planning team', priority: 'High' as const, daysBefore: 2, dependsOn: ['run-of-show', 'vendors'], resources: ['Checklist', 'Backup contacts'] },
]

// Use the longest existing fallback task lead time as the minimum planning baseline.
export const MINIMUM_PREPARATION_LEAD_DAYS = Math.max(...fallbackTasks.map(task => task.daysBefore))

function deadline(eventDate: string, daysBefore: number): string {
  const eventTime = new Date(`${eventDate}T00:00:00.000Z`).getTime()
  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)
  return new Date(Math.max(today.getTime(), eventTime - daysBefore * 86_400_000)).toISOString().slice(0, 10)
}

export function buildFallbackStrategy(input: EventInput): MastermindStrategy {
  const tasks = fallbackTasks.map(({ daysBefore, ...task }) => ({
    ...task,
    deadline: deadline(input.eventDate, daysBefore),
  }))
  const knownIds = new Set(tasks.map(task => task.id))
  const safeTasks = tasks.map(task => ({
    ...task,
    dependsOn: task.dependsOn.filter(id => knownIds.has(id) && id !== task.id),
  }))

  return normalizeStrategyForEvent({
    phases: [
      { id: 'discover', name: 'Scope and constraints', taskIds: ['scope', 'venue'] },
      { id: 'prepare', name: 'Vendors and guest readiness', taskIds: ['vendors', 'guest-plan', 'catering'] },
      { id: 'execute', name: 'Event-day readiness', taskIds: ['run-of-show', 'buffer', 'rehearsal'] },
    ],
    tasks: safeTasks,
    assumptions: [
      `The event is for approximately ${input.guestCount} guests.`,
      'All category costs are estimates unless the user supplies verified quotations.',
      'A responsible lead can be assigned to each listed task.',
    ],
    constraints: [
      `Do not exceed the user-provided total budget of INR ${input.budget}.`,
      `Complete event-day preparations by ${input.eventDate}.`,
      `Plan specifically for a ${input.eventType}.`,
    ],
    initialRisks: [
      { id: 'vendor-delay', description: 'A core vendor may be delayed or become unavailable.', severity: 'high', mitigation: 'Confirm a backup contact before the final week.' },
      { id: 'attendance-variance', description: 'Attendance may exceed the current guest estimate.', severity: 'medium', mitigation: 'Confirm headcount and protect catering contingency.' },
    ],
  }, input)
}

export function validateStrategyForEvent(strategy: MastermindStrategy, input: EventInput): boolean {
  return validateStrategy(strategy, input)
}

function applyStrategyFeedback(
  strategy: MastermindStrategy,
  input: EventInput,
  feedback: ReviewIssue[],
): MastermindStrategy {
  const revised = structuredClone(strategy)

  for (const issue of feedback) {
    if (issue.code === 'dependency_missing') {
      const task = revised.tasks.find(item => item.id === issue.targetTaskId)
      const dependency = revised.tasks.find(item => item.id === issue.requiredTaskId)
      if (task && dependency && task.id !== dependency.id && !task.dependsOn.includes(dependency.id)) {
        task.dependsOn.push(dependency.id)
      }
    } else if (issue.targetAgent === 'mastermind') {
      const id = issue.targetTaskId || `revision-${issue.affectedTask.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`
      if (revised.tasks.some(task => task.id === id)) continue
      revised.tasks.push({
        id,
        name: issue.affectedTask,
        owner: 'Planning lead',
        priority: issue.severity === 'critical' ? 'Critical' : 'High',
        deadline: deadline(input.eventDate, 2),
        dependsOn: [],
        resources: [issue.correction],
      })
      revised.phases.push({
        id: `revision-phase-${revised.phases.length + 1}`,
        name: 'Critic-requested planning correction',
        taskIds: [id],
      })
    }
  }
  return revised
}

export async function runMastermind(input: EventInput, options: MastermindOptions = {}): Promise<AgentRun<MastermindStrategy>> {
  const generated = await generateStructuredAgentOutput(
    'Mastermind',
    instructions,
    { event: input, previousStrategy: options.previous ?? null, feedback: options.feedback ?? [] },
    strategySchema,
    options.useGemini !== false,
  )

  const base = generated ?? options.previous ?? buildFallbackStrategy(input)
  const output = normalizeStrategyForEvent(
    options.feedback?.length ? applyStrategyFeedback(base, input, options.feedback) : base,
    input,
  )
  const valid = strategySchema.safeParse(output)
  if (!valid.success || (valid.success && !validateStrategy(valid.data, input))) {
    if (generated) {
      logAgentDiagnostic({
        agent: 'Mastermind',
        category: valid.success ? 'semantic_validation_failed' : 'schema_validation_failed',
        providerStatus: null,
        responseReceived: true,
        jsonParsingFailed: false,
        schemaValidationFailed: !valid.success,
        timeoutOccurred: false,
      })
    }
    return { output: buildFallbackStrategy(input), mode: 'fallback' }
  }
  return { output: valid.data, mode: generated ? 'live' : 'fallback' }
}
