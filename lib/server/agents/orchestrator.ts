import { buildBudget } from '../budget-engine'
import type { EventInput, FinalPlanStatus, PlanResult } from '../types'
import { runSimulation, type SimulationResult } from '../simulation'
import {
  BUDGET_OVERRUN_REVIEW_THRESHOLD_PERCENT,
  reviewPlanRules,
  runDevilsAdvocate,
  type CriticContext,
} from './devils-advocate'
import { runMastermind, type AgentRun } from './mastermind'
import { runWorkhorse, validateExecutionForStrategy } from './workhorse'
import { validateStrategyForEvent } from './mastermind'
import type {
  AgentActivity,
  AgentMode,
  DevilsReview,
  MastermindStrategy,
  ReviewIssue,
  WorkhorseExecution,
} from './types'

export type AgentServices = {
  mastermind: (
    input: EventInput,
    options: { useGemini?: boolean; previous?: MastermindStrategy; feedback?: ReviewIssue[] },
  ) => ReturnType<typeof runMastermind>
  workhorse: (
    input: EventInput,
    strategy: MastermindStrategy,
    options: {
      useGemini?: boolean
      previous?: WorkhorseExecution
      feedback?: ReviewIssue[]
      budget: ReturnType<typeof buildBudget>
    },
  ) => ReturnType<typeof runWorkhorse>
  critic: (context: CriticContext, useGemini?: boolean) => ReturnType<typeof runDevilsAdvocate>
}

export type OrchestrationOptions = {
  useGemini?: boolean
  maxRevisionRounds?: number
  agents?: AgentServices
}

const defaultAgents: AgentServices = {
  mastermind: runMastermind,
  workhorse: runWorkhorse,
  critic: runDevilsAdvocate,
}

const defaultRevisionLimit = 3

function logActivity(
  agent: AgentActivity['agent'],
  action: string,
  summary: string,
  mode: AgentMode,
  status: AgentActivity['status'],
  revision: number,
): AgentActivity {
  return {
    agent,
    action,
    summary,
    mode,
    status,
    revision,
    timestamp: new Date().toISOString(),
  }
}

function executionSummary(execution: WorkhorseExecution): string {
  return `${execution.tasks.length} tasks, ${execution.timeline.length} scheduled steps, ${execution.backupArrangements.length} backup arrangements.`
}

function mergeIssues(...groups: ReviewIssue[][]): ReviewIssue[] {
  const issues = new Map<string, ReviewIssue>()
  for (const issue of groups.flat()) {
    const key = `${issue.code}|${issue.targetAgent}|${issue.targetTaskId ?? issue.affectedTask}`
    if (!issues.has(key)) issues.set(key, issue)
  }
  return [...issues.values()]
}

function finalStatus(
  input: EventInput,
  strategy: MastermindStrategy,
  execution: WorkhorseExecution,
  budget: ReturnType<typeof buildBudget>,
  review: DevilsReview,
  issues: ReviewIssue[],
): FinalPlanStatus {
  if (budget.financialFeasibility.status === 'INFEASIBLE' || budget.exceedsBudget) return 'INFEASIBLE'
  if (budget.financialFeasibility.status === 'REQUIRES_SCOPE_CHANGE') return 'REQUIRES_SCOPE_CHANGE'

  const categorySum = budget.categories.reduce((sum, category) => sum + category.amount, 0)
  const budgetValid = categorySum === budget.expenditure
    && budget.expenditure + budget.contingency === input.budget
    && !budget.exceedsBudget
  const planValid = validateStrategyForEvent(strategy, input)
    && validateExecutionForStrategy(execution, strategy, input.eventDate)
  const hasCriticalFinding = issues.some(issue => issue.severity === 'critical')
  if (
    !budgetValid
    || !planValid
    || review.status !== 'APPROVED'
    || issues.length > 0
    || hasCriticalFinding
  ) return 'MANUAL_REVIEW'
  return 'APPROVED'
}

function getMode(modes: AgentMode[]): 'gemini' | 'fallback' | 'mixed' {
  const hasLive = modes.includes('live')
  const hasFallback = modes.includes('fallback')
  if (hasLive && hasFallback) return 'mixed'
  return hasLive ? 'gemini' : 'fallback'
}

function orderedExecution(execution: WorkhorseExecution, strategy: MastermindStrategy): WorkhorseExecution {
  const remaining = [...strategy.tasks]
  const ordered: string[] = []
  const done = new Set<string>()
  while (remaining.length) {
    const position = remaining.findIndex(task => task.dependsOn.every(id => done.has(id)))
    if (position < 0) break
    const [task] = remaining.splice(position, 1)
    ordered.push(task.id)
    done.add(task.id)
  }
  const byId = new Map(ordered.map((id, position) => [id, position]))
  return {
    ...execution,
    timeline: [...execution.timeline].sort((a, b) =>
      a.time.localeCompare(b.time)
      || (byId.get(a.taskId) ?? Number.MAX_SAFE_INTEGER)
      - (byId.get(b.taskId) ?? Number.MAX_SAFE_INTEGER),
    ),
  }
}

function toPlanResult(
  input: EventInput,
  strategy: MastermindStrategy,
  execution: WorkhorseExecution,
  budget: ReturnType<typeof buildBudget>,
  initialSimulation: SimulationResult,
  finalSimulation: SimulationResult,
  review: DevilsReview,
  status: FinalPlanStatus,
  activities: AgentActivity[],
  corrections: string[],
  revisionRounds: number,
  maxRevisionRounds: number,
): PlanResult {
  const approved = status === 'APPROVED'
  const feasibility = budget.financialFeasibility.status === 'FEASIBLE'
    ? `Indicative planning floor is INR ${budget.financialFeasibility.planningFloorPerGuest.toLocaleString('en-IN')} per guest; budget is INR ${budget.financialFeasibility.budgetPerGuest.toLocaleString('en-IN')} per guest. Estimates are assumptions, not vendor quotations.`
    : `${budget.financialFeasibility.status}: INR ${budget.financialFeasibility.budgetPerGuest.toLocaleString('en-IN')} per guest is below the indicative planning floor of INR ${budget.financialFeasibility.planningFloorPerGuest.toLocaleString('en-IN')}. Do not treat this plan as financially feasible.`

  const finalExecution = orderedExecution(execution, strategy)
  return {
    financialFeasibility: budget.financialFeasibility,
    eventOverview: {
      name: `${input.eventType} for ${input.guestCount} guests`,
      type: input.eventType,
      date: input.eventDate,
      guestCount: input.guestCount,
      budget: input.budget,
      feasibilityVerdict: approved ? feasibility : `${feasibility} Final status: ${status}.`,
    },
    robustness: {
      before: initialSimulation.robustnessScore,
      after: finalSimulation.robustnessScore,
      budgetOverrunRiskBefore: `${initialSimulation.overrunProbability}%`,
      budgetOverrunRiskAfter: `${finalSimulation.overrunProbability}%`,
      simulationRuns: finalSimulation.runs,
      simulationDisclaimer: 'Simulation estimates are not guarantees of financial safety.',
      costVerification: 'assumed',
    },
    budgetBreakdown: {
      categories: budget.categories.map(category => ({
        category: category.category,
        amount: category.amount,
        range: category.range,
        verification: 'assumed',
      })),
      totalBudget: input.budget,
      plannedExpenditure: budget.expenditure,
      remainingContingency: budget.contingency,
    },
    timeline: finalExecution.timeline.map(({ time, task, owner, status }) => ({ time, task, owner, status })),
    tasks: finalExecution.tasks.map(({ name, owner, deadline, priority, status }) => ({
      name,
      owner,
      deadline,
      priority,
      status,
    })),
    devilAdvocate: {
      mostFragileTask: finalSimulation.fragileTasks[0]?.name ?? 'No task exceeded the modeled fragility checks.',
      fragileTasks: finalSimulation.fragileTasks,
      potentialBudgetOverrun: `${finalSimulation.overrunProbability}% estimated probability in ${finalSimulation.runs} seeded runs.`,
      vendorDelayRisk: `${finalSimulation.vendorDelayRisk}% estimated vendor-delay probability.`,
      increasedGuestTurnoutRisk: 'Turnout variation up to 20% is included in the seeded simulation.',
      planBActions: finalExecution.backupArrangements,
      status,
      issues: review.issues,
    },
    collaboration: {
      status,
      mode: getMode(activities.map(activity => activity.mode)),
      revisionRounds,
      maxRevisionRounds,
      corrections,
      issues: review.issues,
      simulationAssumptions: [
        ...finalSimulation.assumptions,
        `An estimated budget-overrun probability of ${BUDGET_OVERRUN_REVIEW_THRESHOLD_PERCENT}% or more requires manual review; simulation results are not guarantees.`,
      ],
      strategy: {
        phases: strategy.phases.map(phase => ({ id: phase.id, name: phase.name })),
        assumptions: strategy.assumptions,
        constraints: strategy.constraints,
      },
    },
    agentActivity: activities,
  }
}

export async function orchestrateEventPlan(
  input: EventInput,
  options: OrchestrationOptions = {},
): Promise<PlanResult> {
  const useGemini = options.useGemini !== false
  const agents = options.agents ?? defaultAgents
  const requestedRevisionLimit = options.maxRevisionRounds ?? defaultRevisionLimit
  const maxRevisionRounds = Number.isFinite(requestedRevisionLimit)
    ? Math.min(defaultRevisionLimit, Math.max(0, Math.floor(requestedRevisionLimit)))
    : defaultRevisionLimit
  const activities: AgentActivity[] = []
  const corrections: string[] = []
  let finalIssues: ReviewIssue[] = []
  let finalStatusValue: FinalPlanStatus = 'MANUAL_REVIEW'

  let strategyRun: AgentRun<MastermindStrategy> = await agents.mastermind(input, { useGemini })
  activities.push(logActivity(
    'Mastermind',
    'Analyzed the event constraints and produced a phase-based task strategy.',
    `${strategyRun.output.tasks.length} tasks across ${strategyRun.output.phases.length} phases; ${strategyRun.output.assumptions.length} assumptions.`,
    strategyRun.mode,
    strategyRun.mode === 'fallback' ? 'fallback' : 'completed',
    0,
  ))

  let allocationRatio = 0.9
  let budget = buildBudget(input, allocationRatio)
  let workhorseRun = await agents.workhorse(input, strategyRun.output, { useGemini, budget })
  let execution = workhorseRun.output
  activities.push(logActivity(
    'Workhorse',
    'Created the schedule and checklist from Mastermind’s strategy.',
    `${executionSummary(execution)} Deterministic expenditure: INR ${budget.expenditure.toLocaleString('en-IN')}; contingency: INR ${budget.contingency.toLocaleString('en-IN')}; authorized total: INR ${input.budget.toLocaleString('en-IN')}.`,
    workhorseRun.mode,
    workhorseRun.mode === 'fallback' ? 'fallback' : 'completed',
    0,
  ))

  const initialSimulation = runSimulation(input, budget, execution)
  let finalSimulation = initialSimulation
  let finalReviewRun: AgentRun<DevilsReview> | null = null
  let revisionRounds = 0
  let budgetAdjustmentAttempted = false

  while (true) {
    const reviewContext: CriticContext = {
      input,
      strategy: strategyRun.output,
      execution,
      budget,
      simulation: finalSimulation,
      revision: revisionRounds,
    }
    finalReviewRun = await agents.critic(reviewContext, useGemini)
    const review = finalReviewRun.output
    finalIssues = mergeIssues(review.issues, reviewPlanRules(reviewContext))
    const effectiveReview: DevilsReview = {
      status: review.status,
      issues: finalIssues,
    }
    const approved = finalStatus(
      input,
      strategyRun.output,
      execution,
      budget,
      effectiveReview,
      finalIssues,
    ) === 'APPROVED'
    finalStatusValue = finalStatus(
      input,
      strategyRun.output,
      execution,
      budget,
      effectiveReview,
      finalIssues,
    )

    activities.push(logActivity(
      "Devil's Advocate",
      approved ? 'Reviewed the actual plan and approved it.' : 'Reviewed the actual plan and requested specific revisions.',
      approved
        ? `Approved after reviewing ${execution.tasks.length} tasks and ${finalSimulation.runs} simulation runs.`
        : `${finalIssues.length} actionable issue(s): ${finalIssues.map(issue => issue.code).join(', ') || 'final approval gate requires clarification'}.`,
      finalReviewRun.mode,
      approved ? 'approved' : 'revision_requested',
      revisionRounds,
    ))

    if (approved) break
    const deterministicBudgetBlock = budget.financialFeasibility.status !== 'FEASIBLE'
      || budget.exceedsBudget
    const nonProgressingBudgetIssue = (issue: ReviewIssue) =>
      budgetAdjustmentAttempted && (issue.code === 'budget_risk' || issue.code === 'contingency_low')
    const actionableIssues = finalIssues.filter(issue =>
      issue.targetAgent !== 'user' && !nonProgressingBudgetIssue(issue),
    )
    const hasAgentAction = actionableIssues.length > 0
    if (deterministicBudgetBlock || !hasAgentAction || revisionRounds >= maxRevisionRounds) {
      activities.push(logActivity(
        "Devil's Advocate",
        !deterministicBudgetBlock && hasAgentAction
          ? 'Revision limit reached; unresolved findings require manual review.'
          : 'Final approval gate blocked; manual user review is required.',
        `${finalIssues.length} issue(s) remain unresolved; final status: ${finalStatusValue}.`,
        finalReviewRun.mode,
        finalStatusValue === 'INFEASIBLE'
          ? 'infeasible'
          : finalStatusValue === 'REQUIRES_SCOPE_CHANGE'
            ? 'requires_scope_change'
            : 'manual_review',
        revisionRounds,
      ))
      break
    }

    revisionRounds++
    const mastermindFeedback = actionableIssues.filter(issue => issue.targetAgent === 'mastermind')
    const workhorseFeedback = actionableIssues.filter(issue => issue.targetAgent === 'workhorse')
    activities.push(logActivity(
      "Devil's Advocate",
      `Sent ${actionableIssues.length} validated finding(s) to ${mastermindFeedback.length ? 'Mastermind and Workhorse' : 'Workhorse'}.`,
      actionableIssues.map(issue => `${issue.severity}: ${issue.correction}`).join(' '),
      finalReviewRun.mode,
      'revision_requested',
      revisionRounds,
    ))

    if (mastermindFeedback.length) {
      const previousStrategy = strategyRun.output
      strategyRun = await agents.mastermind(input, {
        useGemini,
        previous: previousStrategy,
        feedback: mastermindFeedback,
      })
      activities.push(logActivity(
        'Mastermind',
        'Revised the strategy in response to critic feedback.',
        `${strategyRun.output.tasks.length} strategy tasks after ${mastermindFeedback.length} routed correction(s).`,
        strategyRun.mode,
        'revised',
        revisionRounds,
      ))
    }

    const previousExecution = execution
    if (
      !budgetAdjustmentAttempted
      && finalIssues.some(issue => issue.code === 'budget_risk' || issue.code === 'contingency_low')
    ) {
      allocationRatio = 0.8
      budgetAdjustmentAttempted = true
    }
    budget = buildBudget(input, allocationRatio)
    workhorseRun = await agents.workhorse(input, strategyRun.output, {
      useGemini,
      budget,
      previous: previousExecution,
      feedback: workhorseFeedback,
    })
    execution = workhorseRun.output
    corrections.push(...workhorseRun.corrections)
    finalSimulation = runSimulation(input, budget, execution)
    activities.push(logActivity(
      'Workhorse',
      'Revised the execution plan using Devil’s Advocate feedback.',
      `${executionSummary(execution)} ${workhorseRun.corrections.length} correction(s) applied; deterministic expenditure: INR ${budget.expenditure.toLocaleString('en-IN')}; contingency: INR ${budget.contingency.toLocaleString('en-IN')}; authorized total: INR ${input.budget.toLocaleString('en-IN')}; simulation rerun.`,
      workhorseRun.mode,
      'revised',
      revisionRounds,
    ))
  }

  const finalReviewContext: CriticContext = {
    input,
    strategy: strategyRun.output,
    execution,
    budget,
    simulation: finalSimulation,
    revision: revisionRounds,
  }
  finalIssues = mergeIssues(finalReviewRun?.output.issues ?? [], reviewPlanRules(finalReviewContext))
  const finalReview: DevilsReview = {
    status: finalReviewRun?.output.status ?? 'REVISION_REQUIRED',
    issues: finalIssues,
  }
  finalStatusValue = finalStatus(
    input,
    strategyRun.output,
    execution,
    budget,
    finalReview,
    finalIssues,
  )
  const finalWorkhorseActivity = [...activities].reverse().find(activity => activity.agent === 'Workhorse')
  if (finalWorkhorseActivity) {
    finalWorkhorseActivity.summary = `${executionSummary(execution)} Final deterministic expenditure: INR ${budget.expenditure.toLocaleString('en-IN')}; contingency: INR ${budget.contingency.toLocaleString('en-IN')}; authorized total: INR ${input.budget.toLocaleString('en-IN')}.`
  }
  activities.push(logActivity(
    "Devil's Advocate",
    'Applied the final approval gate to the reviewed plan.',
    `Final status: ${finalStatusValue}; budget, feasibility, task uniqueness, dates, dependencies, and critic findings checked.`,
    finalReviewRun?.mode ?? 'fallback',
    finalStatusValue === 'APPROVED'
      ? 'approved'
      : finalStatusValue === 'INFEASIBLE'
        ? 'infeasible'
        : finalStatusValue === 'REQUIRES_SCOPE_CHANGE'
          ? 'requires_scope_change'
          : 'manual_review',
    revisionRounds,
  ))

  return toPlanResult(
    input,
    strategyRun.output,
    execution,
    budget,
    initialSimulation,
    finalSimulation,
    finalReview,
    finalStatusValue,
    activities,
    [...new Set(corrections)],
    revisionRounds,
    maxRevisionRounds,
  )
}
