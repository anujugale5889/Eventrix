'use client'

import { ArrowDownRight, ArrowRight, CalendarDays, CircleDollarSign, ClipboardCheck, Plus, ShieldCheck, Sparkles } from 'lucide-react'
import { formatMoney, type EventInput, type PlanResult } from '@/lib/plan'

function agentStatusLabel(status?: string): string {
  switch (status) {
    case 'completed': return 'Completed'
    case 'fallback': return 'Fallback execution'
    case 'revision_requested': return 'Revision requested'
    case 'revised': return 'Revision completed'
    case 'approved': return 'Approved'
    case 'manual_review': return 'Manual review'
    case 'requires_scope_change': return 'Scope change required'
    case 'infeasible': return 'Infeasible'
    default: return 'Status unavailable'
  }
}

function agentModeLabel(mode?: string): string {
  if (mode === 'live') return 'Live Gemini'
  if (mode === 'fallback') return 'Deterministic fallback'
  return 'Execution mode unavailable'
}

export function Overview({ onCreate, onWorkspace, input, plan, userName }: {
  onCreate: () => void
  onWorkspace: () => void
  input: EventInput | null
  plan: PlanResult | null
  userName?: string
}) {
  const score = typeof plan?.robustness?.after === 'number' ? plan.robustness.after : null
  const tasksRemaining = Array.isArray(plan?.tasks)
    ? plan.tasks.filter(task => !['done', 'complete', 'completed'].includes((task.status || '').toLowerCase())).length
    : null
  const stats = [
    { label: 'Events in this session', value: plan ? '1' : '0', note: plan ? 'Current event plan' : 'No events yet', icon: CalendarDays },
    { label: 'Total budget', value: input && plan ? formatMoney(input.budget) : '—', note: plan ? 'For this event' : 'Available after planning', icon: CircleDollarSign },
    { label: 'Tasks remaining', value: tasksRemaining === null ? '—' : String(tasksRemaining), note: tasksRemaining === null ? 'No checklist available' : 'In this event plan', icon: ClipboardCheck },
    { label: 'Plan robustness', value: score === null ? '—' : `${score}%`, note: 'After optimization', icon: ShieldCheck },
  ]
  const recentActivity = [...(plan?.agentActivity ?? [])].slice(-2).reverse()
  const eventTitle = plan && input
    ? plan.eventOverview?.name || plan.eventOverview?.type || input.eventType
    : null

  return <div className="mx-auto max-w-[1280px]">
    <header className="flex flex-wrap items-end justify-between gap-5">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-3xl font-semibold tracking-[-0.05em] md:text-4xl">Hey {userName?.trim() || 'there'}!</h1>
          <span className="text-xs text-muted-foreground">Overview · Your planning workspace</span>
        </div>
        <p className="mt-2 text-sm font-medium">Got an event idea? Let&apos;s make it happen.</p>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">From the first idea to the final checklist, let&apos;s turn your vision into an event worth remembering.</p>
      </div>
      <button onClick={onCreate} className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:opacity-85">
        <Plus size={17}/> Create Event
      </button>
    </header>

    <div className="mt-7 grid gap-3 lg:grid-cols-[2fr_1fr]">
      <section className="overview-hero relative flex min-h-[290px] flex-col overflow-hidden rounded-[22px] p-6 md:p-8">
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">Your event outlook</p>
            <p className="mt-2 text-xs text-primary-foreground/70">A clearer picture, from the start.</p>
          </div>
          <span className="rounded-full border border-primary-foreground/25 bg-primary-foreground/10 px-3 py-1.5 text-[11px] font-medium">Your workspace</span>
        </div>
        <div className="relative z-10 mt-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary-foreground/70">Plan smart. Stay ready.</p>
          <h2 className="mt-3 max-w-md text-balance text-3xl font-medium leading-[1.08] tracking-[-0.05em] md:text-[40px]">
            {eventTitle ? `${eventTitle}, ready for what’s next.` : 'Great events are made in the details.'}
          </h2>
          <p className="mt-3 max-w-sm text-sm leading-6 text-primary-foreground/75">
            {eventTitle
              ? 'Your current plan brings the details together. Review its schedule, tasks, budget and findings.'
              : 'Build a thoughtful plan, test what could go wrong, and make your next move with confidence.'}
          </p>
        </div>
        {eventTitle && input && <p className="relative z-10 mt-3 text-xs text-primary-foreground/75">
          {input.eventDate} <span aria-hidden="true">·</span> {input.guestCount.toLocaleString()} guests <span aria-hidden="true">·</span> {formatMoney(input.budget)}
        </p>}
        <button onClick={eventTitle ? onWorkspace : onCreate} className="relative z-10 mt-6 inline-flex w-fit items-center gap-2 rounded-full bg-primary-foreground px-4 py-2.5 text-xs font-semibold text-primary transition hover:opacity-90">
          {eventTitle ? 'Open current plan' : 'Start planning'} <ArrowRight size={14}/>
        </button>
        <div aria-hidden="true" className="hero-lines"><span/><span/><span/></div>
      </section>

      <section className="overview-gauge flex min-h-[290px] flex-col rounded-[22px] border border-border p-6">
        <div className="flex items-start justify-between gap-4">
          <div><h2 className="text-sm font-semibold">Plan robustness</h2><p className="mt-1 text-xs text-muted-foreground">After optimization</p></div>
          <span className="rounded-full bg-foreground/10 px-3 py-1 text-[10px] font-medium text-foreground/75">Your score</span>
        </div>
        <div className="relative mx-auto mt-7 flex h-[128px] w-[220px] items-end justify-center overflow-hidden">
          <div className="gauge-arc absolute top-0 size-[220px] rounded-full"/>
          <div className="relative pb-1 text-center">
            <p className="text-4xl font-light tracking-tight">{score === null ? '—' : `${score}%`}</p>
            <p className="mt-1 text-xs text-muted-foreground">{score === null ? 'Awaiting your first plan' : 'Optimized score'}</p>
          </div>
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-border pt-4 text-xs">
          <span className="text-muted-foreground">Built to handle the unexpected</span>
          <ShieldCheck size={15} className="text-primary"/>
        </div>
      </section>
    </div>

    <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(({ label, value, note, icon: Icon }, index) => <section key={label} className={`${index === 0 ? 'overview-highlight' : 'border border-border bg-card'} flex min-h-[142px] flex-col justify-between rounded-[20px] p-5`}>
        <div className="flex items-start justify-between gap-2"><span className="text-[11px] font-semibold uppercase tracking-[0.1em] opacity-70">{label}</span><Icon size={16} strokeWidth={1.7} className="opacity-70"/></div>
        <div><p className="text-[30px] font-light leading-none tracking-[-0.05em]">{value}</p><p className="mt-2 text-xs opacity-65">{note}</p></div>
      </section>)}
    </div>

    <div className="mt-3 grid gap-3 lg:grid-cols-[1.15fr_1fr_0.85fr]">
      <section className="flex min-h-[245px] flex-col rounded-[20px] border border-border bg-card p-6">
        <div className="flex items-start justify-between">
          <div><h2 className="text-sm font-semibold">Your events</h2><p className="mt-1 text-xs text-muted-foreground">Everything you&apos;re working on.</p></div>
          <CalendarDays size={17} className="text-muted-foreground"/>
        </div>
        <div className="flex flex-1 flex-col justify-center py-6">
          {eventTitle && input ? <>
            <p className="text-xl font-medium tracking-tight">{eventTitle}</p>
            <p className="mt-2 text-xs text-muted-foreground">{input.eventDate} · {input.guestCount.toLocaleString()} guests</p>
            <button onClick={onWorkspace} className="mt-4 inline-flex w-fit items-center gap-2 text-xs font-semibold text-primary">Open current plan <ArrowRight size={14}/></button>
          </> : <>
            <p className="text-xl font-medium tracking-tight">A blank canvas for<br/>your next big idea.</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">Create an event to see it in your workspace.</p>
            <button onClick={onCreate} className="mt-4 inline-flex w-fit items-center gap-2 text-xs font-semibold text-primary">Create your first event <ArrowRight size={14}/></button>
          </>}
        </div>
      </section>

      <section className="flex min-h-[245px] flex-col rounded-[20px] border border-border bg-card p-6">
        <div className="flex items-start justify-between">
          <div><h2 className="text-sm font-semibold">Recent activity</h2><p className="mt-1 text-xs text-muted-foreground">Updates from your planning team.</p></div>
          <Sparkles size={17} className="text-muted-foreground"/>
        </div>
        <div className="flex flex-1 flex-col justify-center py-6">
          {recentActivity.length > 0 ? <div className="flex flex-col gap-4">
            {recentActivity.map((item, index) => <div key={`${item.agent}-${item.revision}-${index}`} className="flex gap-3">
              <span className="mt-1 size-2 shrink-0 rounded-full bg-primary"/>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-sm font-medium">{item.agent || 'Agent update'}</p>
                  <p className="text-[10px] font-medium text-primary">{agentStatusLabel(item.status)} · {agentModeLabel(item.mode)}</p>
                </div>
                {item.action && <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.action}</p>}
                {item.summary && <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.summary}</p>}
                {item.timestamp && <time dateTime={item.timestamp} className="mt-1 block text-[10px] text-muted-foreground">{new Date(item.timestamp).toLocaleString()}</time>}
              </div>
            </div>)}
          </div> : <>
            <p className="text-xl font-medium tracking-tight">Nothing to report yet.</p>
            <p className="mt-2 max-w-[220px] text-xs leading-5 text-muted-foreground">Planning activity and agent updates will appear here.</p>
          </>}
        </div>
      </section>

      <section className="overview-end flex min-h-[245px] flex-col justify-between rounded-[20px] p-6">
        <div className="flex items-start justify-between">
          <div><h2 className="text-sm font-semibold">Built for the unexpected</h2><p className="mt-1 text-xs text-primary-foreground/70">A better way to plan</p></div>
          <ArrowDownRight size={18}/>
        </div>
        <div>
          <p className="text-2xl font-light leading-tight tracking-[-0.04em]">Plan.<br/>Challenge.<br/>Improve.</p>
          <button onClick={eventTitle ? onWorkspace : onCreate} className="mt-4 inline-flex items-center gap-2 text-xs font-semibold">
            {eventTitle ? 'Explore workspace' : 'Start planning'} <ArrowRight size={14}/>
          </button>
        </div>
      </section>
    </div>
  </div>
}
