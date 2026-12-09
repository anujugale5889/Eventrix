import type { EventInput } from './types'

export type BudgetCategory = { category: string; amount: number; range: string }

export type FinancialFeasibility = {
  status: 'FEASIBLE' | 'REQUIRES_SCOPE_CHANGE' | 'INFEASIBLE'
  budgetPerGuest: number
  planningFloorPerGuest: number
  planningFloor: number
  shortfall: number
  assumptions: string[]
}

export type BudgetResult = {
  categories: BudgetCategory[]
  expenditure: number
  contingency: number
  exceedsBudget: boolean
  restrictiveBudget: boolean
  financialFeasibility: FinancialFeasibility
}

const weights: Record<EventInput['eventType'], number[]> = {
  'College Fest': [0.26, 0.18, 0.16, 0.14, 0.11, 0.08, 0.07],
  Conference: [0.28, 0.14, 0.16, 0.10, 0.12, 0.10, 0.10],
  Wedding: [0.30, 0.16, 0.18, 0.10, 0.10, 0.08, 0.08],
  Birthday: [0.20, 0.16, 0.18, 0.12, 0.12, 0.10, 0.12],
  Other: [0.24, 0.16, 0.16, 0.12, 0.12, 0.10, 0.10],
}

const names = ['Venue', 'Catering', 'Production & Experience', 'Marketing & Invitations', 'Vendors & Services', 'Operations & Staff', 'Decor & Logistics']

const minimumPerGuest: Record<EventInput['eventType'], number> = {
  'College Fest': 350,
  Conference: 500,
  Wedding: 1200,
  Birthday: 500,
  Other: 400,
}

const infeasibleFloorRatio = 0.25

export function buildBudget(input: EventInput, allocationRatio = 0.9): BudgetResult {
  const planningFloorPerGuest = minimumPerGuest[input.eventType]
  const planningFloor = planningFloorPerGuest * input.guestCount
  const budgetPerGuest = Math.round(input.budget / input.guestCount * 100) / 100
  const financialStatus = input.budget < planningFloor * infeasibleFloorRatio
    ? 'INFEASIBLE'
    : input.budget < planningFloor
      ? 'REQUIRES_SCOPE_CHANGE'
      : 'FEASIBLE'
  const restrictiveBudget = financialStatus !== 'FEASIBLE'
  const ratio = Math.min(0.9, Math.max(0.5, allocationRatio))
  const usable = Math.round(input.budget * ratio)
  const categoryWeights = weights[input.eventType]
  const amounts = categoryWeights.map(weight => Math.floor(usable * weight))
  const remainders = categoryWeights
    .map((weight, index) => ({ index, fraction: usable * weight - amounts[index] }))
    .sort((a, b) => b.fraction - a.fraction)
  let unallocated = usable - amounts.reduce((sum, amount) => sum + amount, 0)
  for (let index = 0; index < remainders.length && unallocated > 0; index++, unallocated--) {
    amounts[remainders[index].index]++
  }
  const raw = amounts.map((amount, index) => ({
    category: names[index],
    amount,
    range: `Estimated INR ${amount.toLocaleString('en-IN')}`,
  }))
  const expenditure = raw.reduce((sum, item) => sum + item.amount, 0)
  const contingency = Math.max(0, input.budget - expenditure)
  return {
    categories: raw,
    expenditure,
    contingency,
    exceedsBudget: expenditure > input.budget,
    restrictiveBudget,
    financialFeasibility: {
      status: financialStatus,
      budgetPerGuest,
      planningFloorPerGuest,
      planningFloor,
      shortfall: Math.max(0, planningFloor - input.budget),
      assumptions: [
        `Indicative planning floor for ${input.eventType}: INR ${planningFloorPerGuest.toLocaleString('en-IN')} per guest; this is an estimate, not a vendor quotation.`,
        `Below ${Math.round(infeasibleFloorRatio * 100)}% of the planning floor is INFEASIBLE; below 100% requires a scope change.`,
      ],
    },
  }
}
