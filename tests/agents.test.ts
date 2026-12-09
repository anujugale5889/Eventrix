import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server'
import { POST } from '../app/api/plan/route'
import { buildBudget } from '../lib/server/budget-engine'
import { runDevilsAdvocate, reviewPlanRules } from '../lib/server/agents/devils-advocate'
import { orchestrateEventPlan, type AgentServices } from '../lib/server/agents/orchestrator'
import { buildFallbackStrategy, runMastermind, validateStrategyForEvent } from '../lib/server/agents/mastermind'
import { applyWorkhorseFeedback, buildFallbackExecution, runWorkhorse } from '../lib/server/agents/workhorse'
import {
  executionSchema,
  strategySchema,
  type DevilsReview,
  type ReviewIssue,
} from '../lib/server/agents/types'
import { parseStructuredAgentJson } from '../lib/server/gemini'
import { runSimulation } from '../lib/server/simulation'
import { robustnessComparisonText } from '../lib/plan'
import type { EventInput } from '../lib/server/types'

const event: EventInput = {
  eventType: 'College Fest',
  eventDate: '2027-02-20',
  budget: 500_000,
  guestCount: 250,
}

function apiRequest(body: string, ip: string, contentType = 'application/json'): NextRequest {
  return new NextRequest('http://localhost/api/plan', {
    method: 'POST',
    headers: { 'content-type': contentType, 'x-forwarded-for': ip },
    body,
  })
}

test('Mastermind creates a validated strategy with dependencies and constraints', async () => {
  const result = await runMastermind(event, { useGemini: false })
  assert.equal(result.mode, 'fallback')
  assert.ok(validateStrategyForEvent(result.output, event))
  assert.ok(result.output.tasks.some(task => task.dependsOn.length > 0))
  assert.ok(result.output.constraints.some(item => item.includes(String(event.budget))))
})

test('Workhorse uses the strategy task graph and deterministic budget', async () => {
  const strategy = buildFallbackStrategy(event)
  const budget = buildBudget(event)
  const result = await runWorkhorse(event, strategy, { useGemini: false, budget })
  const executionIds = new Set(result.output.tasks.map(task => task.id))
  assert.equal(result.mode, 'fallback')
  assert.ok(strategy.tasks.every(task => executionIds.has(task.id)))
  assert.equal(result.output.timeline[0].taskId, 'scope')
  assert.equal(budget.expenditure + budget.contingency, event.budget)
})

test('Devil’s Advocate flags a missing strategy task and omitted dependency', () => {
  const strategy = buildFallbackStrategy(event)
  const execution = buildFallbackExecution(strategy)
  execution.tasks = execution.tasks.filter(task => task.id !== 'vendors')
  execution.timeline = execution.timeline.filter(item => item.taskId !== 'vendors')
  const catering = execution.tasks.find(task => task.id === 'catering')
  assert.ok(catering)
  catering.dependsOn = catering.dependsOn.filter(id => id !== 'guest-plan')
  const budget = buildBudget(event)
  const issues = reviewPlanRules({
    input: event,
    strategy,
    execution,
    budget,
    simulation: runSimulation(event, budget, execution),
    revision: 0,
  })
  assert.ok(issues.some(issue => issue.code === 'strategy_coverage' && issue.targetTaskId === 'vendors'))
  assert.ok(issues.some(issue => issue.code === 'dependency_missing' && issue.targetTaskId === 'catering'))
})

test('Workhorse applies critic feedback to an actual plan task', () => {
  const strategy = buildFallbackStrategy(event)
  const execution = buildFallbackExecution(strategy)
  const task = execution.tasks.find(item => item.id === 'catering')
  assert.ok(task)
  task.dependsOn = task.dependsOn.filter(id => id !== 'guest-plan')
  const feedback: ReviewIssue = {
    id: 'dependency-catering',
    code: 'dependency_missing',
    severity: 'high',
    affectedTask: 'Confirm catering quantities',
    targetTaskId: 'catering',
    requiredTaskId: 'guest-plan',
    explanation: 'Guest count is not confirmed first.',
    whyItMatters: 'Catering quantities may be wrong.',
    correction: 'Make guest-plan a prerequisite.',
    targetAgent: 'workhorse',
  }
  const revised = applyWorkhorseFeedback(execution, strategy, event.eventDate, [feedback])
  assert.ok(revised.execution.tasks.find(task => task.id === 'catering')?.dependsOn.includes('guest-plan'))
  assert.equal(revised.corrections.length, 1)
})

test('critic feedback reaches Workhorse and produces a schedule revision', async () => {
  const strategyAgent = await runMastermind(event, { useGemini: false })
  const budget = buildBudget(event)
  const initialExecution = await runWorkhorse(event, strategyAgent.output, { useGemini: false, budget })
  const received: ReviewIssue[][] = []
  let reviewCount = 0
  const scheduleIssue: ReviewIssue = {
    id: 'schedule-risk-test',
    code: 'schedule_risk',
    severity: 'high',
    affectedTask: 'Event-day schedule',
    explanation: 'Injected schedule risk for orchestration verification.',
    whyItMatters: 'The current plan needs more slack.',
    correction: 'Add a recovery buffer.',
    targetAgent: 'workhorse',
  }
  const services: AgentServices = {
    mastermind: runMastermind,
    workhorse: async (input, strategy, options) => {
      received.push(options.feedback ?? [])
      return runWorkhorse(input, strategy, options)
    },
    critic: async () => ({
      mode: 'fallback',
      output: reviewCount++ === 0
        ? { status: 'REVISION_REQUIRED', issues: [scheduleIssue] }
        : { status: 'APPROVED', issues: [] },
    }),
  }
  assert.ok(initialExecution.output.tasks.length > 0)
  const result = await orchestrateEventPlan(event, { useGemini: false, agents: services })
  assert.ok(received.some(issues => issues.some(issue => issue.id === scheduleIssue.id)))
  assert.ok(result.tasks?.some(task => task.name?.includes('recovery buffer')))
  assert.equal(result.collaboration?.revisionRounds, 1)
  assert.equal(result.collaboration?.status, 'APPROVED')
})

test('revision limit preserves critical findings and returns manual review', async () => {
  let reviews = 0
  const criticalIssue: ReviewIssue = {
    id: 'critical-unresolved',
    code: 'other',
    severity: 'critical',
    affectedTask: 'Unresolved safety requirement',
    explanation: 'Injected critical finding for revision-cap verification.',
    whyItMatters: 'Critical issues cannot be silently approved.',
    correction: 'Verify the unresolved safety requirement with the event owner.',
    targetAgent: 'workhorse',
  }
  const services: AgentServices = {
    mastermind: runMastermind,
    workhorse: runWorkhorse,
    critic: async () => {
      reviews++
      return { mode: 'fallback', output: { status: 'REVISION_REQUIRED', issues: [criticalIssue] } }
    },
  }
  const result = await orchestrateEventPlan(event, {
    useGemini: false,
    maxRevisionRounds: 2,
    agents: services,
  })
  assert.equal(reviews, 3)
  assert.equal(result.collaboration?.revisionRounds, 2)
  assert.equal(result.collaboration?.status, 'MANUAL_REVIEW')
  assert.equal(result.devilAdvocate?.status, 'MANUAL_REVIEW')
  assert.equal(result.collaboration?.issues.some(issue => issue.severity === 'critical'), true)
})

test('budget allocation is deterministic and never exceeds even a one-unit budget', () => {
  const ordinary = buildBudget(event)
  const tiny = buildBudget({ ...event, budget: 1, guestCount: 1 })
  for (const result of [ordinary, tiny]) {
    const categoryTotal = result.categories.reduce((sum, item) => sum + item.amount, 0)
    assert.equal(categoryTotal, result.expenditure)
    assert.equal(result.expenditure + result.contingency, result === tiny ? 1 : event.budget)
    assert.ok(result.expenditure <= (result === tiny ? 1 : event.budget))
  }
  assert.deepEqual(buildBudget(event), ordinary)
})

test('seeded simulation reproduces results for the same event and execution', () => {
  const strategy = buildFallbackStrategy(event)
  const execution = buildFallbackExecution(strategy)
  const budget = buildBudget(event)
  assert.deepEqual(
    runSimulation(event, budget, execution),
    runSimulation(event, budget, execution),
  )
})

test('fallback agent runs are reported truthfully in the compatible response shape', async () => {
  const result = await orchestrateEventPlan(event, { useGemini: false, maxRevisionRounds: 0 })
  const agents = new Set(result.agentActivity?.map(activity => activity.agent))
  assert.deepEqual([...agents].sort(), ["Devil's Advocate", 'Mastermind', 'Workhorse'].sort())
  assert.ok(result.agentActivity?.every(activity => activity.mode === 'fallback' && activity.timestamp))
  assert.ok(result.eventOverview && result.budgetBreakdown && result.timeline && result.tasks)
  assert.equal(result.collaboration?.mode, 'fallback')
})

test('missing Gemini credentials produce redacted diagnostics and deterministic fallback', async () => {
  const savedKey = process.env.GEMINI_API_KEY
  const originalWarn = console.warn
  const logs: string[] = []
  delete process.env.GEMINI_API_KEY
  console.warn = (...args: Parameters<typeof console.warn>) => {
    logs.push(args.map(value => String(value)).join(' '))
  }

  try {
    const result = await runMastermind(event)
    assert.equal(result.mode, 'fallback')
    assert.equal(logs.length, 1)
    const diagnostic = JSON.parse(logs[0].replace('[eventrix-agent] ', '')) as Record<string, unknown>
    assert.equal(diagnostic.agent, 'Mastermind')
    assert.equal(diagnostic.category, 'missing_api_key')
    assert.equal(diagnostic.responseReceived, false)
    assert.equal(diagnostic.jsonParsingFailed, false)
    assert.equal(diagnostic.schemaValidationFailed, false)
    assert.equal('apiKey' in diagnostic, false)
  } finally {
    console.warn = originalWarn
    if (savedKey === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = savedKey
  }
})

test('malformed or schema-invalid Gemini JSON is rejected safely', () => {
  assert.equal(parseStructuredAgentJson('{not-json', strategySchema), null)
  assert.equal(parseStructuredAgentJson('{"unexpected":true}', strategySchema), null)
  assert.equal(parseStructuredAgentJson('{"unexpected":true}', executionSchema), null)
})

test('critic status type supports explicit approval and revision-required results', () => {
  const approved: DevilsReview = { status: 'APPROVED', issues: [] }
  assert.equal(approved.status, 'APPROVED')
})

test('identical robustness scores are not described as an improvement', () => {
  assert.equal(robustnessComparisonText(72, 72), 'Optimization did not change the robustness score.')
  assert.equal(robustnessComparisonText(72, 80), 'Robustness improved by 8 points after optimization.')
})

test('invalid calendar dates are rejected by the plan API', async () => {
  const response = await POST(apiRequest(
    JSON.stringify({ ...event, eventDate: '2027-02-31' }),
    '198.51.100.15',
  ))
  assert.equal(response.status, 400)
})

test('short lead time requires manual review without retrying agent work', async () => {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const eventDate = [
    tomorrow.getFullYear(),
    String(tomorrow.getMonth() + 1).padStart(2, '0'),
    String(tomorrow.getDate()).padStart(2, '0'),
  ].join('-')
  const result = await orchestrateEventPlan({
    ...event,
    eventDate,
    budget: 500_000,
    guestCount: 100,
  }, { useGemini: false })

  assert.equal(result.collaboration?.status, 'MANUAL_REVIEW')
  assert.equal(result.collaboration?.revisionRounds, 0)
  assert.ok(result.collaboration?.issues.some(issue => issue.code === 'preparation_lead_time'))
})

test('budget overrun review threshold blocks approval and is not retried repeatedly', async () => {
  const strategy = buildFallbackStrategy(event)
  const execution = buildFallbackExecution(strategy)
  const budget = buildBudget(event)
  const simulation = runSimulation(event, budget, execution)
  const atThreshold = reviewPlanRules({
    input: event,
    strategy,
    execution,
    budget,
    simulation: { ...simulation, overrunProbability: 20 },
    revision: 0,
  })
  const belowThreshold = reviewPlanRules({
    input: event,
    strategy,
    execution,
    budget,
    simulation: { ...simulation, overrunProbability: 19 },
    revision: 0,
  })
  assert.ok(atThreshold.some(issue => issue.code === 'budget_risk'))
  assert.equal(belowThreshold.some(issue => issue.code === 'budget_risk'), false)

  const riskIssue: ReviewIssue = {
    id: 'budget-risk-test',
    code: 'budget_risk',
    severity: 'high',
    affectedTask: 'Budget overrun risk',
    explanation: 'Injected modeled risk for approval-gate verification.',
    whyItMatters: 'The estimated overrun probability exceeds the review threshold.',
    correction: 'Reduce discretionary allocation and review any remaining risk.',
    targetAgent: 'workhorse',
  }
  const services: AgentServices = {
    mastermind: runMastermind,
    workhorse: runWorkhorse,
    critic: async () => ({
      mode: 'fallback',
      output: { status: 'REVISION_REQUIRED', issues: [riskIssue] },
    }),
  }
  const result = await orchestrateEventPlan(event, { useGemini: false, agents: services })
  assert.equal(result.collaboration?.status, 'MANUAL_REVIEW')
  assert.equal(result.collaboration?.revisionRounds, 1)
  assert.ok(result.collaboration?.simulationAssumptions.some(assumption => assumption.includes('20%')))
})

test('deterministically infeasible one-unit budget does not trigger revision retries', async () => {
  const result = await orchestrateEventPlan(
    { ...event, budget: 1, guestCount: 1 },
    { useGemini: false },
  )

  assert.equal(result.collaboration?.status, 'INFEASIBLE')
  assert.equal(result.collaboration?.revisionRounds, 0)
  assert.equal(result.budgetBreakdown?.plannedExpenditure, 1)
  assert.equal(result.budgetBreakdown?.remainingContingency, 0)
})

test('conference planning keeps exact budget totals and labels modeled risk', async () => {
  const conferenceDate = new Date()
  conferenceDate.setDate(conferenceDate.getDate() + 30)
  const conference: EventInput = {
    eventType: 'Conference',
    eventDate: [
      conferenceDate.getFullYear(),
      String(conferenceDate.getMonth() + 1).padStart(2, '0'),
      String(conferenceDate.getDate()).padStart(2, '0'),
    ].join('-'),
    budget: 3_455_678,
    guestCount: 3_489,
  }
  const result = await orchestrateEventPlan(conference, { useGemini: false })
  const categorySum = result.budgetBreakdown?.categories?.reduce(
    (sum, category) => sum + (category.amount ?? 0),
    0,
  )

  assert.equal(categorySum, result.budgetBreakdown?.plannedExpenditure)
  assert.equal(
    (result.budgetBreakdown?.plannedExpenditure ?? 0)
      + (result.budgetBreakdown?.remainingContingency ?? 0),
    conference.budget,
  )
  assert.equal(result.robustness?.simulationRuns, 1000)
  assert.equal(result.robustness?.costVerification, 'assumed')
  assert.ok(result.robustness?.simulationDisclaimer?.includes('not guarantees'))
  assert.ok(result.collaboration?.simulationAssumptions.some(assumption => assumption.includes('20%')))
  if (Number.parseInt(String(result.robustness?.budgetOverrunRiskAfter), 10) >= 20) {
    assert.equal(result.collaboration?.status, 'MANUAL_REVIEW')
  }
})

test('POST /api/plan returns the existing frontend-compatible response shape', async () => {
  const response = await POST(apiRequest(JSON.stringify(event), '198.51.100.10'))
  const body = await response.json() as Record<string, unknown>
  assert.equal(response.status, 200)
  assert.ok(body.eventOverview)
  assert.ok(body.budgetBreakdown)
  assert.ok(body.timeline)
  assert.ok(body.tasks)
  assert.ok(body.collaboration)
  assert.ok(body.agentActivity)
})

test('POST /api/plan rejects malformed, oversized, and wrong-content-type requests', async () => {
  const malformed = await POST(apiRequest('{', '198.51.100.11'))
  const oversized = await POST(apiRequest(JSON.stringify({ ...event, extra: 'x'.repeat(17_000) }), '198.51.100.12'))
  const wrongType = await POST(apiRequest(JSON.stringify(event), '198.51.100.13', 'text/plain'))
  assert.equal(malformed.status, 400)
  assert.equal(oversized.status, 413)
  assert.equal(wrongType.status, 415)
})

test('POST /api/plan applies the per-process request limit', async () => {
  const statuses: number[] = []
  for (let index = 0; index < 11; index++) {
    const response = await POST(apiRequest('{', '198.51.100.14'))
    statuses.push(response.status)
  }
  assert.deepEqual(statuses.slice(0, 10), Array(10).fill(400))
  assert.equal(statuses[10], 429)
})
