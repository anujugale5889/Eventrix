import { z } from 'zod'

const datePattern = /^\d{4}-\d{2}-\d{2}$/

export const taskPrioritySchema = z.enum(['Critical', 'High', 'Medium', 'Low'])
export const issueSeveritySchema = z.enum(['critical', 'high', 'medium', 'low'])
export const issueTargetSchema = z.enum(['mastermind', 'workhorse', 'user'])
export const agentModeSchema = z.enum(['live', 'fallback'])

export const strategyTaskSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(180),
  owner: z.string().min(1).max(80),
  priority: taskPrioritySchema,
  deadline: z.string().regex(datePattern),
  dependsOn: z.array(z.string().min(1).max(64)).max(20),
  resources: z.array(z.string().min(1).max(120)).max(12),
})

export const strategySchema = z.object({
  phases: z.array(z.object({
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(120),
    taskIds: z.array(z.string().min(1).max(64)).max(30),
  }).strict()).min(1).max(10),
  tasks: z.array(strategyTaskSchema).min(1).max(30),
  assumptions: z.array(z.string().min(1).max(300)).max(12),
  constraints: z.array(z.string().min(1).max(300)).max(12),
  initialRisks: z.array(z.object({
    id: z.string().min(1).max(64),
    description: z.string().min(1).max(300),
    severity: issueSeveritySchema,
    mitigation: z.string().min(1).max(300),
  }).strict()).max(12),
}).strict()

export const executionSchema = z.object({
  tasks: z.array(z.object({
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(180),
    owner: z.string().min(1).max(80),
    deadline: z.string().regex(datePattern),
    priority: taskPrioritySchema,
    status: z.string().min(1).max(40),
    dependsOn: z.array(z.string().min(1).max(64)).max(20),
  }).strict()).min(1).max(40),
  timeline: z.array(z.object({
    time: z.string().min(1).max(80),
    taskId: z.string().min(1).max(64),
    task: z.string().min(1).max(180),
    owner: z.string().min(1).max(80),
    status: z.string().min(1).max(40),
  }).strict()).min(1).max(40),
  backupArrangements: z.array(z.string().min(1).max(300)).max(10),
}).strict()

export const reviewIssueSchema = z.object({
  id: z.string().min(1).max(64),
  code: z.enum([
    'strategy_coverage',
    'dependency_missing',
    'dependency_order',
    'deadline_invalid',
    'budget_arithmetic',
    'contingency_low',
    'backup_missing',
    'schedule_buffer_missing',
    'budget_risk',
    'schedule_risk',
    'resource_shortage',
    'financial_feasibility',
    'preparation_lead_time',
    'duplicate_task',
    'event_execution_date',
    'other',
  ]),
  severity: issueSeveritySchema,
  affectedTask: z.string().min(1).max(180),
  targetTaskId: z.string().min(1).max(64).optional(),
  requiredTaskId: z.string().min(1).max(64).optional(),
  explanation: z.string().min(1).max(400),
  whyItMatters: z.string().min(1).max(400),
  correction: z.string().min(1).max(400),
  targetAgent: issueTargetSchema,
}).strict()

export const reviewSchema = z.object({
  status: z.enum(['APPROVED', 'REVISION_REQUIRED']),
  issues: z.array(reviewIssueSchema).max(30),
}).strict()

export type AgentMode = z.infer<typeof agentModeSchema>
export type TaskPriority = z.infer<typeof taskPrioritySchema>
export type StrategyTask = z.infer<typeof strategyTaskSchema>
export type MastermindStrategy = z.infer<typeof strategySchema>
export type WorkhorseExecution = z.infer<typeof executionSchema>
export type ReviewIssue = z.infer<typeof reviewIssueSchema>
export type DevilsReview = z.infer<typeof reviewSchema>

export type AgentActivity = {
  agent: 'Mastermind' | 'Workhorse' | "Devil's Advocate"
  action: string
  status: 'completed' | 'fallback' | 'revision_requested' | 'revised' | 'approved' | 'manual_review' | 'requires_scope_change' | 'infeasible'
  mode: AgentMode
  revision: number
  timestamp: string
  summary: string
}
