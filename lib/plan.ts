export type EventInput = { eventType: string; eventDate: string; budget: number; guestCount: number }
export type FinalPlanStatus = 'APPROVED' | 'MANUAL_REVIEW' | 'REQUIRES_SCOPE_CHANGE' | 'INFEASIBLE'

export type PlanIssue = {
  id: string
  code: string
  severity: 'critical' | 'high' | 'medium' | 'low'
  affectedTask: string
  explanation: string
  whyItMatters: string
  correction: string
  targetAgent: 'mastermind' | 'workhorse' | 'user'
  targetTaskId?: string
  requiredTaskId?: string
}

export type PlanResult = {
  financialFeasibility?: {
    status: 'FEASIBLE' | 'REQUIRES_SCOPE_CHANGE' | 'INFEASIBLE'
    budgetPerGuest: number
    planningFloorPerGuest: number
    planningFloor: number
    shortfall: number
    assumptions: string[]
  }
  eventOverview?: { name?: string; type?: string; date?: string; guestCount?: number; budget?: number; feasibilityVerdict?: string }
  robustness?: {
    before?: number
    after?: number
    budgetOverrunRiskBefore?: string | number
    budgetOverrunRiskAfter?: string | number
    simulationRuns?: number
    simulationDisclaimer?: string
    costVerification?: 'assumed' | 'verified'
  }
  budgetBreakdown?: {
    categories?: { category: string; amount?: number; range?: string; verification?: string }[]
    totalBudget?: number
    plannedExpenditure?: number
    remainingContingency?: number
  }
  timeline?: { time?: string; task?: string; owner?: string; status?: string }[]
  tasks?: { name?: string; owner?: string; deadline?: string; priority?: string; status?: string }[]
  devilAdvocate?: {
    mostFragileTask?: string
    potentialBudgetOverrun?: string
    vendorDelayRisk?: string
    increasedGuestTurnoutRisk?: string
    planBActions?: string[]
    fragileTasks?: { id: string; name: string; reason: string }[]
    status?: FinalPlanStatus
    issues?: PlanIssue[]
  }
  collaboration?: {
    status: FinalPlanStatus
    mode: 'gemini' | 'fallback' | 'mixed'
    revisionRounds: number
    maxRevisionRounds: number
    corrections: string[]
    issues: PlanIssue[]
    simulationAssumptions: string[]
    strategy: {
      phases: { id: string; name: string }[]
      assumptions: string[]
      constraints: string[]
    }
  }
  agentActivity?: {
    agent?: string
    action?: string
    status?: 'completed' | 'fallback' | 'revision_requested' | 'revised' | 'approved' | 'manual_review' | 'requires_scope_change' | 'infeasible'
    mode?: 'live' | 'fallback'
    revision?: number
    timestamp?: string
    summary?: string
    time?: string
  }[]
  [key: string]: unknown
}

export async function generatePlan(input: EventInput): Promise<PlanResult> {
  let response: Response
  try {
    response = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
  } catch {
    throw new Error('Could not reach the planning service. Check your connection and try again.')
  }
  let data: unknown
  try { data = await response.json() } catch { data = null }
  if (!response.ok) {
    const message = data && typeof data === 'object' && 'error' in data && typeof data.error === 'string' ? data.error : response.status === 404 ? 'The planning service is not available yet. Connect /api/plan and try again.' : 'The planning service could not generate a plan. Please try again.'
    throw new Error(message)
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The planning service returned an invalid response. Please try again.')
  const payload = data as Record<string, unknown>
  if (typeof payload.error === 'string') throw new Error(payload.error)
  const plan = payload.plan ?? payload.result ?? payload
  if (!plan || typeof plan !== 'object' || Array.isArray(plan) || Object.keys(plan).length === 0) throw new Error('The planning service returned an empty plan. Please try again.')
  return plan as PlanResult
}

export const formatMoney = (value: number) => `₹${new Intl.NumberFormat('en-IN').format(value)}`

export function robustnessComparisonText(before?: number, after?: number): string {
  if (typeof before !== 'number' || typeof after !== 'number') {
    return 'Compare the plan before and after optimization.'
  }
  if (before === after) return 'Optimization did not change the robustness score.'
  if (after > before) return `Robustness improved by ${after - before} points after optimization.`
  return `Robustness decreased by ${before - after} points after optimization.`
}
