import { generateStructuredAgentOutput } from '../gemini'
import type { BudgetResult } from '../budget-engine'
import type { EventInput } from '../types'
import type { SimulationResult } from '../simulation'
import type { AgentMode, DevilsReview, MastermindStrategy, ReviewIssue, WorkhorseExecution } from './types'
import { reviewSchema } from './types'
import { MINIMUM_PREPARATION_LEAD_DAYS, type AgentRun } from './mastermind'
import { currentDateIso, EVENT_EXECUTION_ID, isEventExecutionTask, isValidIsoDate } from './plan-constraints'

const instructions = `You are Devil's Advocate, the independent event-plan critic. Inspect the actual event input, Mastermind strategy, Workhorse execution, deterministic budget, and simulation. Report only specific issues supported by those inputs. Check task coverage, dependencies/order, deadlines, budget and contingency, vendor backups, schedule slack, and resource gaps. Every issue must include a concrete correction and the responsible agent. Return APPROVED only when no actionable issues remain; otherwise return REVISION_REQUIRED. Do not invent vendor quotations or redo budget arithmetic. Return only JSON matching the supplied review schema.`

export const BUDGET_OVERRUN_REVIEW_THRESHOLD_PERCENT = 20

export type CriticContext = {
  input: EventInput
  strategy: MastermindStrategy
  execution: WorkhorseExecution
  budget: BudgetResult
  simulation: SimulationResult
  revision: number
}

function issue(
  code: ReviewIssue['code'],
  severity: ReviewIssue['severity'],
  affectedTask: string,
  explanation: string,
  whyItMatters: string,
  correction: string,
  targetAgent: ReviewIssue['targetAgent'],
  details: { targetTaskId?: string; requiredTaskId?: string } = {},
): ReviewIssue {
  return {
    id: `${code}-${(details.targetTaskId ?? affectedTask.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 48)}`.slice(0, 64),
    code,
    severity,
    affectedTask,
    explanation,
    whyItMatters,
    correction,
    targetAgent,
    ...details,
  }
}

export function reviewPlanRules(context: CriticContext): ReviewIssue[] {
  const { input, strategy, execution, budget, simulation } = context
  const issues: ReviewIssue[] = []
  const strategyIds = new Set(strategy.tasks.map(task => task.id))
  const strategyEventTasks = strategy.tasks.filter(task => isEventExecutionTask(task.id, task.name))
  if (strategyIds.size !== strategy.tasks.length) {
    issues.push(issue(
      'duplicate_task',
      'critical',
      'Mastermind strategy',
      'The strategy contains duplicate task identifiers.',
      'Duplicate identifiers make dependencies ambiguous.',
      'Assign one stable unique identifier to each strategy task.',
      'mastermind',
    ))
  }
  if (strategyEventTasks.length !== 1 || strategyEventTasks[0]?.id !== EVENT_EXECUTION_ID) {
    issues.push(issue(
      'duplicate_task',
      'critical',
      'Event execution',
      'The strategy must contain exactly one canonical event-execution task.',
      'Duplicate or missing event execution can produce conflicting event-day plans.',
      'Keep one task with the stable event-execution identifier.',
      'mastermind',
    ))
  } else if (strategyEventTasks[0].deadline !== input.eventDate) {
    issues.push(issue(
      'event_execution_date',
      'critical',
      strategyEventTasks[0].name,
      'The strategy event-execution task is not dated on the requested event date.',
      'The event itself cannot be scheduled on another day.',
      `Set event execution to ${input.eventDate}.`,
      'mastermind',
      { targetTaskId: EVENT_EXECUTION_ID },
    ))
  }

  const executionIds = new Set(execution.tasks.map(task => task.id))
  if (executionIds.size !== execution.tasks.length) {
    issues.push(issue(
      'duplicate_task',
      'critical',
      'Workhorse execution plan',
      'The execution plan contains duplicate task identifiers.',
      'Duplicate identifiers make schedule and dependency validation ambiguous.',
      'Assign one stable unique identifier to each execution task.',
      'workhorse',
    ))
  }
  const executionEventTasks = execution.tasks.filter(task => isEventExecutionTask(task.id, task.name))
  if (executionEventTasks.length !== 1 || executionEventTasks[0]?.id !== EVENT_EXECUTION_ID) {
    issues.push(issue(
      'duplicate_task',
      'critical',
      'Event execution',
      'The execution plan must contain exactly one canonical event-execution task.',
      'Duplicate or missing event execution can produce conflicting event-day plans.',
      'Keep one task with the stable event-execution identifier.',
      'workhorse',
    ))
  } else if (executionEventTasks[0].deadline !== input.eventDate) {
    issues.push(issue(
      'event_execution_date',
      'critical',
      executionEventTasks[0].name,
      'The event-execution deadline is not the requested event date.',
      'The event itself cannot be scheduled on another day.',
      `Set event execution to ${input.eventDate}.`,
      'workhorse',
      { targetTaskId: EVENT_EXECUTION_ID },
    ))
  }

  if (budget.financialFeasibility.status !== 'FEASIBLE') {
    const feasibility = budget.financialFeasibility
    issues.push(issue(
      'financial_feasibility',
      feasibility.status === 'INFEASIBLE' ? 'critical' : 'high',
      'Budget per guest',
      `INR ${feasibility.budgetPerGuest.toLocaleString('en-IN')} per guest is below the INR ${feasibility.planningFloorPerGuest.toLocaleString('en-IN')} planning floor.`,
      'A plan below the transparent planning floor must not be approved as financially feasible.',
      'Change event scope or guest count; the requested budget will not be increased automatically.',
      'user',
    ))
  }

  const eventDateTime = Date.parse(`${input.eventDate}T00:00:00.000Z`)
  const todayTime = Date.parse(`${currentDateIso()}T00:00:00.000Z`)
  const preparationLeadDays = Math.floor((eventDateTime - todayTime) / 86_400_000)
  if (
    Number.isFinite(preparationLeadDays)
    && preparationLeadDays < MINIMUM_PREPARATION_LEAD_DAYS
  ) {
    issues.push(issue(
      'preparation_lead_time',
      'high',
      'Preparation lead time',
      `Only ${preparationLeadDays} day(s) remain, below the ${MINIMUM_PREPARATION_LEAD_DAYS}-day planning baseline used for the scope and capacity task.`,
      'The existing dependency chain assumes scope and capacity are confirmed before venue, vendor, guest, and catering commitments.',
      'Require manual confirmation that the dependent preparation tasks can be completed in the available time.',
      'user',
    ))
  }

  const executionById = new Map(execution.tasks.map(task => [task.id, task]))
  const timelinePosition = new Map(execution.timeline.map((item, index) => [item.taskId, index]))

  for (const strategyTask of strategy.tasks) {
    if (!isValidIsoDate(strategyTask.deadline)
      || strategyTask.deadline < currentDateIso()
      || strategyTask.deadline > input.eventDate) {
      issues.push(issue(
        'deadline_invalid',
        strategyTask.priority === 'Critical' ? 'critical' : 'high',
        strategyTask.name,
        `The strategy deadline ${strategyTask.deadline} is outside the available planning window.`,
        'Preparation cannot be scheduled in the past or after the event.',
        'Set a feasible deadline from today through the requested event date.',
        'mastermind',
        { targetTaskId: strategyTask.id },
      ))
    }

    const plannedTask = executionById.get(strategyTask.id)
    if (!plannedTask) {
      issues.push(issue(
        'strategy_coverage',
        strategyTask.priority === 'Critical' ? 'critical' : 'high',
        strategyTask.name,
        'A task required by Mastermind is absent from Workhorse output.',
        'The strategy requirement would not be carried into execution.',
        `Add the missing task "${strategyTask.name}" to the execution checklist.`,
        'workhorse',
        { targetTaskId: strategyTask.id },
      ))
      continue
    }

    for (const dependencyId of strategyTask.dependsOn) {
      if (!plannedTask.dependsOn.includes(dependencyId)) {
        issues.push(issue(
          'dependency_missing',
          'high',
          plannedTask.name,
          `The execution task omits the strategy dependency "${dependencyId}".`,
          'The task may start before its prerequisite is complete.',
          `Add "${dependencyId}" as a prerequisite and schedule it first.`,
          'workhorse',
          { targetTaskId: strategyTask.id, requiredTaskId: dependencyId },
        ))
      } else if ((timelinePosition.get(dependencyId) ?? Infinity) >= (timelinePosition.get(strategyTask.id) ?? -Infinity)) {
        issues.push(issue(
          'dependency_order',
          'high',
          plannedTask.name,
          `The prerequisite "${dependencyId}" is not scheduled before this task.`,
          'A dependent task can be blocked on event preparation.',
          'Reorder the schedule so the prerequisite finishes first.',
          'workhorse',
          { targetTaskId: strategyTask.id, requiredTaskId: dependencyId },
        ))
      }
    }
  }

  const today = currentDateIso()
  for (const task of execution.tasks) {
    if (!isValidIsoDate(task.deadline) || task.deadline > input.eventDate || task.deadline < today) {
      issues.push(issue(
        'deadline_invalid',
        task.priority === 'Critical' ? 'critical' : 'high',
        task.name,
        `The task deadline ${task.deadline} is outside the available planning window.`,
        'The task cannot be completed as scheduled before the event.',
        'Set a feasible deadline no earlier than today and no later than the event date.',
        'workhorse',
        { targetTaskId: task.id },
      ))
    }
  }

  const categorySum = budget.categories.reduce((sum, category) => sum + category.amount, 0)
  if (
    categorySum !== budget.expenditure
    || budget.expenditure + budget.contingency !== input.budget
    || budget.expenditure > input.budget
  ) {
    issues.push(issue(
      'budget_arithmetic',
      'critical',
      'Budget breakdown',
      'Deterministic category totals do not reconcile to expenditure, contingency, and requested budget.',
      'The plan may spend more than the user authorized or misstate available contingency.',
      'Recalculate every category and keep total expenditure plus contingency equal to the requested budget.',
      'workhorse',
    ))
  }

  if (budget.contingency < input.budget * 0.05) {
    issues.push(issue(
      'contingency_low',
      'high',
      'Remaining contingency',
      'Less than five percent of the requested budget remains as contingency.',
      'Ordinary cost variation could exceed available funds.',
      'Reduce discretionary category allocations while keeping all totals within budget.',
      'workhorse',
    ))
  }

  if (execution.backupArrangements.length === 0) {
    issues.push(issue(
      'backup_missing',
      'medium',
      'Vendor and venue backup',
      'No backup arrangement is present in the execution plan.',
      'A supplier cancellation could block a critical event dependency.',
      'Add a specific alternate vendor contact or venue contingency.',
      'workhorse',
    ))
  }

  const hasBuffer = execution.tasks.some(task => task.id === 'buffer' || /buffer|slack/i.test(task.name))
  if (!hasBuffer) {
    issues.push(issue(
      'schedule_buffer_missing',
      'medium',
      'Event-day schedule',
      'The execution plan has no identifiable schedule-buffer task.',
      'Small setup or vendor delays may cascade into guest-facing activities.',
      'Add a schedule buffer before event-day setup and guest arrival.',
      'workhorse',
    ))
  }

  if (simulation.overrunProbability >= BUDGET_OVERRUN_REVIEW_THRESHOLD_PERCENT) {
    issues.push(issue(
      'budget_risk',
      'high',
      'Budget overrun risk',
      `The seeded simulation estimates a ${simulation.overrunProbability}% chance of exceeding budget.`,
      `An estimated overrun probability of ${BUDGET_OVERRUN_REVIEW_THRESHOLD_PERCENT}% or more requires human review; simulation results are not guarantees.`,
      'Apply the deterministic lower allocation once, then require manual review if the estimated risk remains at or above the threshold.',
      'workhorse',
    ))
  }
  if (simulation.scheduleDisruptionRisk >= 60) {
    issues.push(issue(
      'schedule_risk',
      'high',
      'Schedule disruption risk',
      `The seeded simulation estimates a ${simulation.scheduleDisruptionRisk}% chance of schedule disruption.`,
      'The current event schedule may not absorb the modeled vendor and timing disruptions.',
      'Add schedule slack or resequence tasks, then rerun the simulation.',
      'workhorse',
    ))
  }

  return issues
}

function mergeIssues(...groups: ReviewIssue[][]): ReviewIssue[] {
  const merged = new Map<string, ReviewIssue>()
  for (const finding of groups.flat()) {
    const key = `${finding.code}|${finding.targetAgent}|${finding.targetTaskId ?? finding.affectedTask}`
    if (!merged.has(key)) merged.set(key, finding)
  }
  return [...merged.values()]
}

export async function runDevilsAdvocate(
  context: CriticContext,
  useGemini = true,
): Promise<AgentRun<DevilsReview>> {
  const generated = await generateStructuredAgentOutput(
    "Devil's Advocate",
    instructions,
    context,
    reviewSchema,
    useGemini,
  )
  const deterministicIssues = reviewPlanRules(context)
  const issues = mergeIssues(generated?.issues ?? [], deterministicIssues)

  if (generated?.status === 'REVISION_REQUIRED' && issues.length === 0) {
    issues.push(issue(
      'other',
      'medium',
      'Plan review',
      'The critic requested a revision but returned no actionable finding.',
      'The requested correction cannot be routed or verified without a specific issue.',
      'Return a specific issue and actionable correction, or approve the current plan.',
      'workhorse',
    ))
  }

  return {
    output: {
      status: issues.length === 0 ? 'APPROVED' : 'REVISION_REQUIRED',
      issues,
    },
    mode: generated ? 'live' : 'fallback',
  }
}
