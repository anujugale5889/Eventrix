import type { EventInput } from '../types'
import type { MastermindStrategy, StrategyTask, WorkhorseExecution } from './types'

export const EVENT_EXECUTION_ID = 'event-execution'

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const PREPARATION_TERMS = /\b(plan|planning|prepare|preparation|setup|set up|rehearsal|schedule|run of show|confirm|finalize)\b/i
const EXECUTION_TERMS = /\b(execute|execution|host|conduct|deliver|run)\b/i
const EVENT_TERMS = /\b(event|festival|fest|conference|wedding|birthday)\b/i

export function currentDateIso(): string {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
}

export function isEventExecutionTask(id: string, name: string): boolean {
  if (id === EVENT_EXECUTION_ID) return true
  if (PREPARATION_TERMS.test(name)) return false
  return EXECUTION_TERMS.test(name) && EVENT_TERMS.test(name)
}

function eventExecutionTask(deadline: string, dependsOn: string[]): StrategyTask {
  return {
    id: EVENT_EXECUTION_ID,
    name: 'Execute the event program and manage on-site operations',
    owner: 'Event lead',
    priority: 'Critical',
    deadline,
    dependsOn: dependsOn.slice(0, 20),
    resources: ['Approved run of show', 'Event-day operations checklist'],
  }
}

function uniqueTopologicalOrder(tasks: StrategyTask[]): StrategyTask[] | null {
  const remaining = [...tasks]
  const ordered: StrategyTask[] = []
  const done = new Set<string>()
  while (remaining.length) {
    const index = remaining.findIndex(task => task.dependsOn.every(id => done.has(id)))
    if (index < 0) return null
    const [task] = remaining.splice(index, 1)
    ordered.push(task)
    done.add(task.id)
  }
  return ordered
}

export function normalizeStrategyForEvent(strategy: MastermindStrategy, input: EventInput): MastermindStrategy {
  const seen = new Set<string>()
  const tasks = strategy.tasks.filter(task => {
    if (isEventExecutionTask(task.id, task.name) || seen.has(task.id)) return false
    seen.add(task.id)
    return true
  }).map(task => ({ ...task, dependsOn: [...new Set(task.dependsOn)] }))

  if (tasks.length >= 30) {
    const removable = [...tasks].reverse().find(task => task.priority !== 'Critical')
    const removeId = (removable ?? tasks[tasks.length - 1]).id
    tasks.splice(tasks.findIndex(task => task.id === removeId), 1)
  }

  const knownIds = new Set(tasks.map(task => task.id))
  for (const task of tasks) {
    task.dependsOn = task.dependsOn.filter(id => id !== task.id && knownIds.has(id))
  }

  const dependents = new Set(tasks.flatMap(task => task.dependsOn))
  const terminalPreparationTasks = tasks.filter(task => !dependents.has(task.id))
  const eventTask = eventExecutionTask(
    input.eventDate,
    terminalPreparationTasks.map(task => task.id),
  )

  const phases = strategy.phases.map(phase => ({
    ...phase,
    taskIds: [...new Set(phase.taskIds.filter(id => knownIds.has(id)))],
  }))
  const existingEventPhase = phases.find(phase => phase.id === 'event-day-execution')
  if (existingEventPhase) {
    existingEventPhase.taskIds = [...new Set([...existingEventPhase.taskIds, EVENT_EXECUTION_ID])].slice(0, 30)
  } else if (phases.length < 10) {
    phases.push({ id: 'event-day-execution', name: 'Event-day execution', taskIds: [EVENT_EXECUTION_ID] })
  } else {
    const lastPhase = phases[phases.length - 1]
    lastPhase.taskIds = [...new Set([...lastPhase.taskIds.slice(0, 29), EVENT_EXECUTION_ID])]
  }

  return {
    ...strategy,
    phases: phases.length ? phases : [{ id: 'event-day-execution', name: 'Event-day execution', taskIds: [EVENT_EXECUTION_ID] }],
    tasks: [...tasks, eventTask],
  }
}

type TimelineMoment = { date: string; minutes: number }

function parseClock(value: string): number | null {
  const match = value.match(/(?:^|\s|T)(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i)
  if (!match) return null
  let hour = Number(match[1])
  const minute = Number(match[2])
  const meridiem = match[3]?.toUpperCase()
  if (minute > 59 || hour > 23 || (meridiem && (hour < 1 || hour > 12))) return null
  if (meridiem === 'PM' && hour < 12) hour += 12
  if (meridiem === 'AM' && hour === 12) hour = 0
  return hour * 60 + minute
}

function parseTimelineMoment(value: string, fallbackDate: string): TimelineMoment {
  const dateMatch = value.match(/^(\d{4}-\d{2}-\d{2})/)
  const date = dateMatch && isValidIsoDate(dateMatch[1]) ? dateMatch[1] : fallbackDate
  return { date, minutes: parseClock(value) ?? 9 * 60 }
}

function formatClock(minutes: number): string {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function normalizeExecutionForEvent(
  execution: WorkhorseExecution,
  strategy: MastermindStrategy,
  input: EventInput,
): WorkhorseExecution {
  const canonicalStrategyTask = strategy.tasks.find(task => task.id === EVENT_EXECUTION_ID)
    ?? eventExecutionTask(input.eventDate, [])
  const eventExecution = execution.tasks.find(task => isEventExecutionTask(task.id, task.name))
  const uniqueTasks = new Map<string, WorkhorseExecution['tasks'][number]>()

  for (const task of execution.tasks) {
    if (isEventExecutionTask(task.id, task.name) || uniqueTasks.has(task.id)) continue
    uniqueTasks.set(task.id, { ...task, dependsOn: [...new Set(task.dependsOn)] })
  }
  for (const task of strategy.tasks) {
    if (task.id === EVENT_EXECUTION_ID || uniqueTasks.has(task.id)) continue
    uniqueTasks.set(task.id, {
      id: task.id,
      name: task.name,
      owner: task.owner,
      deadline: task.deadline,
      priority: task.priority,
      status: 'Not started',
      dependsOn: task.dependsOn,
    })
  }

  const taskIds = new Set(uniqueTasks.keys())
  for (const task of uniqueTasks.values()) {
    task.dependsOn = task.dependsOn.filter(id => id !== task.id && taskIds.has(id))
  }
  uniqueTasks.set(EVENT_EXECUTION_ID, {
    id: EVENT_EXECUTION_ID,
    name: canonicalStrategyTask.name,
    owner: canonicalStrategyTask.owner,
    deadline: input.eventDate,
    priority: canonicalStrategyTask.priority,
    status: eventExecution?.status ?? 'Not started',
    dependsOn: canonicalStrategyTask.dependsOn.filter(id => taskIds.has(id)),
  })

  const tasks = [...uniqueTasks.values()]
  const taskById = new Map(tasks.map(task => [task.id, task]))
  const timelineById = new Map<string, WorkhorseExecution['timeline'][number]>()
  for (const item of execution.timeline) {
    const task = taskById.get(item.taskId)
    if (!task || timelineById.has(item.taskId) || isEventExecutionTask(item.taskId, item.task)) continue
    timelineById.set(item.taskId, item)
  }

  const timeline = tasks.map(task => {
    const source = timelineById.get(task.id)
    const parsed = parseTimelineMoment(source?.time ?? task.deadline, task.deadline)
    const date = task.id === EVENT_EXECUTION_ID
      ? input.eventDate
      : parsed.date < currentDateIso() || parsed.date > input.eventDate || parsed.date > task.deadline
        ? task.deadline
        : parsed.date
    return {
      time: `${date} ${formatClock(parsed.minutes)}`,
      taskId: task.id,
      task: task.name,
      owner: task.owner,
      status: source?.status ?? task.status,
    }
  })

  const rankTasks = tasks.map(task => ({
    ...task,
    resources: strategy.tasks.find(item => item.id === task.id)?.resources ?? [],
  }))
  const ordered = uniqueTopologicalOrder(rankTasks)
  const rank = new Map((ordered ?? rankTasks).map((task, index) => [task.id, index]))
  const originalIndex = new Map(timeline.map((item, index) => [item.taskId, index]))
  timeline.sort((left, right) => {
    const leftMoment = parseTimelineMoment(left.time, input.eventDate)
    const rightMoment = parseTimelineMoment(right.time, input.eventDate)
    return leftMoment.date.localeCompare(rightMoment.date)
      || leftMoment.minutes - rightMoment.minutes
      || (rank.get(left.taskId) ?? Number.MAX_SAFE_INTEGER) - (rank.get(right.taskId) ?? Number.MAX_SAFE_INTEGER)
      || (originalIndex.get(left.taskId) ?? 0) - (originalIndex.get(right.taskId) ?? 0)
  })

  return { ...execution, tasks, timeline }
}

export function validateStrategyForEvent(strategy: MastermindStrategy, input: EventInput): boolean {
  const taskIds = new Set(strategy.tasks.map(task => task.id))
  if (taskIds.size !== strategy.tasks.length) return false
  if (strategy.tasks.filter(task => isEventExecutionTask(task.id, task.name)).length !== 1) return false
  const eventTask = strategy.tasks.find(task => task.id === EVENT_EXECUTION_ID)
  if (!eventTask || eventTask.deadline !== input.eventDate) return false

  const today = currentDateIso()
  for (const task of strategy.tasks) {
    if (!isValidIsoDate(task.deadline) || task.deadline < today || task.deadline > input.eventDate) return false
    if (new Set(task.dependsOn).size !== task.dependsOn.length) return false
    if (task.dependsOn.some(id => !taskIds.has(id) || id === task.id)) return false
    if (task.dependsOn.some(id => {
      const dependency = strategy.tasks.find(item => item.id === id)
      return !dependency || dependency.deadline > task.deadline
    })) return false
  }
  if (!uniqueTopologicalOrder(strategy.tasks)) return false
  return strategy.phases.every(phase => phase.taskIds.every(id => taskIds.has(id)))
}

export function validateExecutionForStrategy(
  execution: WorkhorseExecution,
  strategy: MastermindStrategy,
  eventDate: string,
): boolean {
  const taskIds = new Set(execution.tasks.map(task => task.id))
  if (taskIds.size !== execution.tasks.length) return false
  if (!strategy.tasks.every(task => taskIds.has(task.id))) return false
  if (execution.tasks.filter(task => isEventExecutionTask(task.id, task.name)).length !== 1) return false
  const eventTask = execution.tasks.find(task => task.id === EVENT_EXECUTION_ID)
  if (!eventTask || eventTask.deadline !== eventDate) return false

  const today = currentDateIso()
  for (const task of execution.tasks) {
    if (!isValidIsoDate(task.deadline) || task.deadline < today || task.deadline > eventDate) return false
    if (new Set(task.dependsOn).size !== task.dependsOn.length) return false
    if (task.dependsOn.some(id => !taskIds.has(id) || id === task.id)) return false
  }
  if (!uniqueTopologicalOrder(execution.tasks.map(task => ({
    ...task,
    resources: strategy.tasks.find(item => item.id === task.id)?.resources ?? [],
  })))) return false

  if (execution.timeline.length !== execution.tasks.length) return false
  const timelineIds = new Set(execution.timeline.map(item => item.taskId))
  if (timelineIds.size !== execution.timeline.length || [...taskIds].some(id => !timelineIds.has(id))) return false
  const timelinePosition = new Map(execution.timeline.map((item, index) => [item.taskId, index]))

  for (const item of execution.timeline) {
    const task = execution.tasks.find(candidate => candidate.id === item.taskId)
    if (!task) return false
    const moment = parseTimelineMoment(item.time, '')
    if (!isValidIsoDate(moment.date) || moment.date < today || moment.date > eventDate || moment.date > task.deadline) return false
    if (task.id === EVENT_EXECUTION_ID && moment.date !== eventDate) return false
  }
  if (execution.tasks.some(task => task.dependsOn.some(dependency =>
    (timelinePosition.get(dependency) ?? Infinity) >= (timelinePosition.get(task.id) ?? -Infinity),
  ))) return false

  return execution.timeline.every((item, index) => {
    if (index === 0) return true
    const previous = parseTimelineMoment(execution.timeline[index - 1].time, '')
    const current = parseTimelineMoment(item.time, '')
    return previous.date < current.date || (previous.date === current.date && previous.minutes <= current.minutes)
  })
}
