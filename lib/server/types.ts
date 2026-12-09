import type { AgentActivity, ReviewIssue } from './agents/types'

export type EventType = 'College Fest' | 'Conference' | 'Wedding' | 'Birthday' | 'Other'

export type EventInput = {
  eventType: EventType
  eventDate: string
  budget: number
  guestCount: number
}

export type FinalPlanStatus = 'APPROVED' | 'MANUAL_REVIEW' | 'REQUIRES_SCOPE_CHANGE' | 'INFEASIBLE'

export type PlanResult = {
  financialFeasibility?: {
    status: 'FEASIBLE' | 'REQUIRES_SCOPE_CHANGE' | 'INFEASIBLE'
    budgetPerGuest: number
    planningFloorPerGuest: number
    planningFloor: number
    shortfall: number
    assumptions: string[]
  }
  eventOverview?: {
    name?: string
    type?: string
    date?: string
    guestCount?: number
    budget?: number
    feasibilityVerdict?: string
  }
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
    categories?: Array<{ category: string; amount?: number; range?: string; verification?: string }>
    totalBudget?: number
    plannedExpenditure?: number
    remainingContingency?: number
  }
  timeline?: Array<{ time?: string; task?: string; owner?: string; status?: string }>
  tasks?: Array<{ name?: string; owner?: string; deadline?: string; priority?: string; status?: string }>
  devilAdvocate?: {
    mostFragileTask?: string
    potentialBudgetOverrun?: string
    vendorDelayRisk?: string
    increasedGuestTurnoutRisk?: string
    planBActions?: string[]
    fragileTasks?: Array<{ id: string; name: string; reason: string }>
    status?: FinalPlanStatus
    issues?: ReviewIssue[]
  }
  collaboration?: {
    status: FinalPlanStatus
    mode: 'gemini' | 'fallback' | 'mixed'
    revisionRounds: number
    maxRevisionRounds: number
    corrections: string[]
    issues: ReviewIssue[]
    simulationAssumptions: string[]
    strategy: {
      phases: Array<{ id: string; name: string }>
      assumptions: string[]
      constraints: string[]
    }
  }
  agentActivity?: AgentActivity[]
  [key: string]: unknown
}
