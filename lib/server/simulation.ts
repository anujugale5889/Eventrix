import type { BudgetResult } from './budget-engine'
import type { EventInput } from './types'
import type { WorkhorseExecution } from './agents/types'

export type SimulationResult = {
  runs: number
  overrunProbability: number
  vendorDelayRisk: number
  scheduleDisruptionRisk: number
  robustnessScore: number
  fragileTasks: Array<{ id: string; name: string; reason: string }>
  assumptions: string[]
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function seedFromInput(input: EventInput): number {
  const text = `${input.eventType}|${input.eventDate}|${input.budget}|${input.guestCount}`
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function runSimulation(
  input: EventInput,
  budget: BudgetResult,
  execution: WorkhorseExecution,
): SimulationResult {
  const random = seededRandom(seedFromInput(input))
  let overrunRuns = 0
  let vendorDelayRuns = 0
  let disruptionRuns = 0
  let fragileScore = 0
  const runs = 1000
  const hasBackup = execution.backupArrangements.length > 0
    || execution.tasks.some(task => /backup|alternate|secondary/i.test(task.name))
  const bufferCount = execution.tasks.filter(task => /buffer|slack/i.test(task.name)).length
  const daysUntilEvent = Math.max(0, Math.floor(
    (new Date(`${input.eventDate}T00:00:00.000Z`).getTime() - Date.now()) / 86_400_000,
  ))
  const preparationPenalty = daysUntilEvent < 7 ? 0.15 : daysUntilEvent < 21 ? 0.07 : 0
  const vendorDelayChance = hasBackup ? 0.08 : 0.18
  const scheduleDisruptionChance = Math.max(0.04, 0.22 + preparationPenalty - Math.min(bufferCount * 0.06, 0.18))
  const cateringCost = budget.categories.find(item => /catering/i.test(item.category))?.amount
    ?? Math.round(budget.expenditure * 0.2)
  const vendorCost = budget.categories
    .filter(item => /venue|catering|vendor|production/i.test(item.category))
    .reduce((sum, item) => sum + item.amount, 0)

  for (let i = 0; i < runs; i++) {
    const turnoutIncrease = random() * 0.20
    const costOverrun = random() * 0.30
    const vendorDelay = random() < vendorDelayChance
    const scheduleDisruption = random() < scheduleDisruptionChance
    const uncertainCost = budget.expenditure + vendorCost * costOverrun + cateringCost * turnoutIncrease

    if (uncertainCost > input.budget) overrunRuns++
    if (vendorDelay) vendorDelayRuns++
    if (vendorDelay || scheduleDisruption) disruptionRuns++
    if (costOverrun > 0.22 || turnoutIncrease > 0.16) fragileScore++
  }

  const overrunProbability = overrunRuns / runs
  const vendorDelayRisk = vendorDelayRuns / runs
  const scheduleDisruptionRisk = disruptionRuns / runs
  const fragileProbability = fragileScore / runs
  const robustnessScore = Math.max(0, Math.min(100, Math.round(
    100 - overrunProbability * 50 - scheduleDisruptionRisk * 30 - fragileProbability * 20,
  )))

  const fragileTasks = execution.tasks
    .map(task => {
      const downstream = execution.tasks.filter(item => item.dependsOn.includes(task.id)).length
      const daysToDeadline = Math.floor(
        (new Date(`${input.eventDate}T00:00:00.000Z`).getTime()
          - new Date(`${task.deadline}T00:00:00.000Z`).getTime()) / 86_400_000,
      )
      if (downstream >= 2) {
        return { id: task.id, name: task.name, reason: `${downstream} tasks depend on completion of this task.` }
      }
      if (daysToDeadline <= 3) {
        return { id: task.id, name: task.name, reason: 'Deadline is within three days of the event.' }
      }
      return null
    })
    .filter((task): task is { id: string; name: string; reason: string } => task !== null)
    .slice(0, 5)

  return {
    runs,
    overrunProbability: Math.round(overrunProbability * 100),
    vendorDelayRisk: Math.round(vendorDelayRisk * 100),
    scheduleDisruptionRisk: Math.round(scheduleDisruptionRisk * 100),
    robustnessScore,
    fragileTasks,
    assumptions: [
      'Guest turnout varies uniformly from zero to twenty percent above the estimate.',
      'Venue, catering, vendor, and production estimates vary uniformly from zero to thirty percent above estimate.',
      `Vendor-delay chance is ${Math.round(vendorDelayChance * 100)} percent based on backup arrangements in this plan.`,
      `Schedule-disruption chance is ${Math.round(scheduleDisruptionChance * 100)} percent based on preparation time and actual buffer tasks.`,
    ],
  }
}
