'use client'

import { ArrowLeft, ArrowRight, CalendarDays, Check, LoaderCircle, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { type EventInput } from '@/lib/plan'

export function EventForm({ onSubmit, onBack, loading, error }: { onSubmit: (input: EventInput) => void; onBack: () => void; loading: boolean; error: string | null }) {
  const [eventType, setEventType] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [budget, setBudget] = useState('')
  const [guestCount, setGuestCount] = useState('')
  const today = new Date().toLocaleDateString('en-CA')
  const inputClass = 'mt-2 h-14 w-full rounded-xl border border-border bg-card px-4 text-sm text-foreground outline-none transition focus:border-primary focus:ring-4 focus:ring-accent'

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!eventType || !eventDate || eventDate < today || Number(budget) <= 0 || !Number.isInteger(Number(guestCount)) || Number(guestCount) <= 0) return
    onSubmit({ eventType, eventDate, budget: Number(budget), guestCount: Number(guestCount) })
  }
  return <div className="mx-auto max-w-5xl">
    <button onClick={onBack} className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground"><ArrowLeft size={16}/> Back to overview</button>
    <div className="mb-9 flex flex-wrap items-end justify-between gap-4"><div><div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary"><Sparkles size={14}/> A better way to plan</div><h1 className="text-balance text-4xl font-semibold tracking-[-0.05em] md:text-5xl">Let&apos;s create your event.</h1><p className="mt-3 text-[15px] text-muted-foreground">The details make the difference. Start with the essentials.</p></div><div className="rounded-full border border-border px-4 py-2 text-xs font-medium text-muted-foreground">Step 1 of 2 <span className="ml-2 text-foreground">Event details</span></div></div>
    <div className="grid gap-6 lg:grid-cols-[1fr_290px]">
      <form onSubmit={submit} className="eventrix-card rounded-[24px] p-6 md:p-8">
        <div className="mb-8 flex items-start gap-4"><div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary"><CalendarDays size={20}/></div><div><h2 className="text-lg font-semibold tracking-tight">The essentials</h2><p className="mt-1 text-sm text-muted-foreground">Tell us a little about what you&apos;re planning.</p></div></div>
        <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2">
          <label className="text-sm font-semibold">Event type <span className="text-primary">*</span><select required value={eventType} onChange={e => setEventType(e.target.value)} className={inputClass}><option value="">Select an event type</option>{['College Fest', 'Conference', 'Wedding', 'Birthday', 'Other'].map(type => <option key={type}>{type}</option>)}</select><span className="mt-2 block text-xs font-normal text-muted-foreground">Choose the closest match for your event.</span></label>
          <label className="text-sm font-semibold">Event date <span className="text-primary">*</span><input required type="date" min={today} value={eventDate} onChange={e => setEventDate(e.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal text-muted-foreground">When is the big day?</span></label>
          <label className="text-sm font-semibold">Total budget (₹) <span className="text-primary">*</span><input required type="number" min="1" step="1" placeholder="e.g. 500000" value={budget} onChange={e => setBudget(e.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal text-muted-foreground">Your total available budget in Indian rupees.</span></label>
          <label className="text-sm font-semibold">Expected guest count <span className="text-primary">*</span><input required type="number" min="1" step="1" placeholder="e.g. 250" value={guestCount} onChange={e => setGuestCount(e.target.value)} className={inputClass}/><span className="mt-2 block text-xs font-normal text-muted-foreground">An estimate is a great place to start.</span></label>
        </div>
        {error && <div role="alert" className="mt-7 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm leading-6 text-destructive"><strong>We couldn&apos;t generate your plan.</strong><br/>{error}</div>}
        <div className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6"><p className="text-xs leading-5 text-muted-foreground">Your plan will be based on the details you provide.</p><button disabled={loading} type="submit" className="eventrix-action-create inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition hover:opacity-90 disabled:opacity-60">{loading ? <><LoaderCircle size={16} className="animate-spin"/> Generating your plan</> : <>{error ? 'Retry generation' : 'Generate & Stress-Test Plan'} <ArrowRight size={16}/></>}</button></div>
      </form>
      <aside className="eventrix-card rounded-[24px] p-6"><div className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary"><Sparkles size={19}/></div><h2 className="mt-6 text-lg font-semibold tracking-tight">More than a plan.</h2><p className="mt-3 text-sm leading-6 text-muted-foreground">A little foresight goes a long way. EVENTRIX is designed to help you prepare for the unexpected.</p><div className="mt-7 flex flex-col gap-5 border-t border-border pt-6">{['Build a structured event plan', 'Challenge the assumptions', 'Find a stronger way forward'].map(item => <div key={item} className="flex items-start gap-3 text-sm leading-5"><Check size={16} className="mt-0.5 shrink-0 text-primary"/>{item}</div>)}</div></aside>
    </div>
  </div>
}
