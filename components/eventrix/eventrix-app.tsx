'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, Bell, CalendarDays, ChevronDown, CircleHelp, ClipboardList, LayoutGrid, Menu, Moon, Plus, Search, Settings2, Sparkles, Sun, X } from 'lucide-react'
import { EventForm } from './event-form'
import { Overview } from './overview'
import { Results } from './results'
import { SettingsPage } from './settings'
import { UniqueLoading } from '@/components/ui/morph-loading'
import { generatePlan, type EventInput, type PlanResult } from '@/lib/plan'
import { normalizeDisplayName } from '@/lib/profile'
import { EVENTRIX_THEME_KEY, type EventrixTheme } from '@/lib/theme'

type View = 'Overview' | 'Create Event' | 'My Events' | 'Planning Workspace' | 'Settings'
type StartupState = 'loading' | 'welcome' | 'dashboard'

const DISPLAY_NAME_KEY = 'eventrix.display-name.v1'
const nav: { label: View; icon: typeof LayoutGrid; accent: string }[] = [
  { label: 'Overview', icon: LayoutGrid, accent: 'eventrix-nav-overview' },
  { label: 'Create Event', icon: Plus, accent: 'eventrix-nav-create' },
  { label: 'My Events', icon: CalendarDays, accent: 'eventrix-nav-events' },
  { label: 'Planning Workspace', icon: ClipboardList, accent: 'eventrix-nav-planning' },
  { label: 'Settings', icon: Settings2, accent: 'eventrix-nav-settings' },
]

function BrandMark({ large = false }: { large?: boolean }) {
  return (
    <span className={`flex items-center justify-center rounded-xl bg-primary text-primary-foreground ${large ? 'eventrix-brand-mark size-12' : 'size-9'}`}>
      <Sparkles size={large ? 23 : 19} fill="currentColor" strokeWidth={1.5} />
    </span>
  )
}

function StartupLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="eventrix-enter flex flex-col items-center text-center">
        <BrandMark large />
        <p className="mt-4 text-xl font-bold tracking-[-0.07em]">EVENTRIX<span className="text-primary">.</span></p>
        <p className="mt-2 text-sm text-muted-foreground">Getting your event space ready...</p>
        <UniqueLoading variant="morph" size="lg" className="mt-7" />
      </div>
    </main>
  )
}

function PlanningLoading() {
  return (
    <section className="eventrix-enter flex min-h-[calc(100vh-190px)] flex-col items-center justify-center px-4 text-center" aria-live="polite">
      <UniqueLoading variant="morph" size="lg" />
      <h1 className="mt-7 text-2xl font-semibold tracking-[-0.04em]">Planning your event...</h1>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">Our AI agents are working together to build your event plan.</p>
    </section>
  )
}

function NameOnboarding({ onContinue }: { onContinue: (name: string) => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedName = normalizeDisplayName(name)
    if (!normalizedName) {
      setError('Please enter a name up to 40 characters.')
      return
    }
    onContinue(normalizedName)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-10">
      <section aria-labelledby="welcome-title" className="eventrix-card eventrix-enter w-full max-w-[500px] rounded-[28px] p-7 sm:p-10">
        <div className="flex items-center gap-3">
          <BrandMark large />
          <span className="text-[17px] font-bold tracking-[-0.07em]">EVENTRIX<span className="text-primary">.</span></span>
        </div>
        <div className="mt-10">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Your planning space starts here</p>
          <h1 id="welcome-title" className="mt-4 text-3xl font-semibold tracking-[-0.05em] sm:text-4xl">Hey there! 👋</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">Let&apos;s make something memorable. What should we call you?</p>
        </div>
        <form className="mt-8" onSubmit={submit} noValidate>
          <label htmlFor="display-name" className="mb-2 block text-sm font-medium">Your name</label>
          <input
            id="display-name"
            autoComplete="given-name"
            autoFocus
            maxLength={40}
            value={name}
            onChange={event => {
              setName(event.target.value)
              if (error) setError('')
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'name-error' : undefined}
            placeholder="e.g. Alex"
            className="h-12 w-full rounded-xl border border-border bg-background px-4 text-sm outline-none transition focus:border-primary"
          />
          {error && <p id="name-error" role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
          <button type="submit" className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-[0_8px_18px_rgba(36,99,235,0.18)] transition hover:-translate-y-0.5 hover:opacity-90">
            Let&apos;s Go <ArrowRight size={16} />
          </button>
        </form>
        <p className="mt-5 text-center text-xs text-muted-foreground">Your name stays in this browser and isn&apos;t shared with the planning service.</p>
      </section>
    </main>
  )
}

export function EventrixApp() {
  const [startup, setStartup] = useState<StartupState>('loading')
  const [displayName, setDisplayName] = useState('')
  const [theme, setTheme] = useState<EventrixTheme>('light')
  const [storageNotice, setStorageNotice] = useState('')
  const [view, setView] = useState<View>('Overview')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifications, setNotifications] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const requestInFlight = useRef(false)
  const profileMenuRef = useRef<HTMLDivElement>(null)
  const profileTriggerRef = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [input, setInput] = useState<EventInput | null>(null)
  const [plan, setPlan] = useState<PlanResult | null>(null)
  const [hasAttempted, setHasAttempted] = useState(false)

  useEffect(() => {
    let savedName: string | null = null
    try {
      savedName = normalizeDisplayName(window.localStorage.getItem(DISPLAY_NAME_KEY))
      if (!savedName && window.localStorage.getItem(DISPLAY_NAME_KEY) !== null) {
        window.localStorage.removeItem(DISPLAY_NAME_KEY)
      }
    } catch {
      savedName = null
    }

    let savedTheme: EventrixTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    try {
      const storedTheme = window.localStorage.getItem(EVENTRIX_THEME_KEY)
      if (storedTheme === 'light' || storedTheme === 'dark') savedTheme = storedTheme
      else if (storedTheme !== null) window.localStorage.removeItem(EVENTRIX_THEME_KEY)
    } catch {
      savedTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
    }

    if (savedName) setDisplayName(savedName)
    setTheme(savedTheme)
    document.documentElement.dataset.theme = savedTheme
    const frame = window.requestAnimationFrame(() => {
      setStartup(savedName ? 'dashboard' : 'welcome')
    })
    return () => window.cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#090a0d' : '#f4f6fa')
  }, [theme])

  useEffect(() => {
    if (!profileMenuOpen) return

    const focusFrame = window.requestAnimationFrame(() => {
      profileMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    })
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!profileMenuRef.current?.contains(event.target as Node)) setProfileMenuOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false)
        profileTriggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [profileMenuOpen])

  useEffect(() => {
    if (startup !== 'dashboard' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const main = document.querySelector<HTMLElement>('.eventrix-main-panel')
    if (!main || typeof IntersectionObserver === 'undefined') return

    const targets = Array.from(main.querySelectorAll<HTMLElement>('section, article, form.eventrix-card, aside.eventrix-card'))
    if (targets.length === 0) return

    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const target = entry.target as HTMLElement
        if (entry.isIntersecting) {
          target.classList.remove('eventrix-reveal-pending')
          target.classList.add('eventrix-reveal-visible')
        } else if (target.classList.contains('eventrix-reveal-visible')) {
          target.classList.remove('eventrix-reveal-visible')
          target.classList.add('eventrix-reveal-pending')
        }
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' })

    targets.forEach((target, index) => {
      target.classList.add('eventrix-reveal')
      target.style.setProperty('--eventrix-reveal-delay', `${(index % 4) * 55}ms`)
      const bounds = target.getBoundingClientRect()
      if (bounds.top > window.innerHeight || bounds.bottom < 0) {
        target.classList.add('eventrix-reveal-pending')
      } else {
        target.classList.add('eventrix-reveal-visible')
      }
      observer.observe(target)
    })

    return () => {
      observer.disconnect()
      targets.forEach(target => {
        target.classList.remove('eventrix-reveal', 'eventrix-reveal-pending', 'eventrix-reveal-visible')
        target.style.removeProperty('--eventrix-reveal-delay')
      })
    }
  }, [startup, view])

  const changeTheme = (nextTheme: EventrixTheme) => {
    setTheme(nextTheme)
    document.documentElement.dataset.theme = nextTheme
    try {
      window.localStorage.setItem(EVENTRIX_THEME_KEY, nextTheme)
      setStorageNotice('')
    } catch {
      setStorageNotice('Your theme is active for this session, but could not be saved in this browser.')
    }
  }

  const saveDisplayName = (name: string): boolean => {
    setDisplayName(name)
    try {
      window.localStorage.setItem(DISPLAY_NAME_KEY, name)
      setStorageNotice('')
      return true
    } catch {
      setStorageNotice('Your name could not be saved in this browser, but you can continue.')
      return false
    }
  }

  const navigate = (next: View) => {
    setView(next)
    setMobileOpen(false)
    setNotifications(false)
    setProfileMenuOpen(false)
    if (next === 'Create Event') setError(null)
  }

  const continueWithName = (name: string) => {
    saveDisplayName(name)
    setStartup('dashboard')
  }

  const submit = async (values: EventInput) => {
    if (requestInFlight.current) return
    requestInFlight.current = true
    setLoading(true)
    setError(null)
    setHasAttempted(true)
    try {
      const result = await generatePlan(values)
      setInput(values)
      setPlan(result)
      setView('Planning Workspace')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setView('Create Event')
    } finally {
      requestInFlight.current = false
      setLoading(false)
    }
  }

  const matchingNav = query.trim()
    ? nav.filter(item => item.label.toLowerCase().includes(query.toLowerCase()))
    : []

  if (startup === 'loading') return <StartupLoading />
  if (startup === 'welcome') return <NameOnboarding onContinue={continueWithName} />

  return (
    <div className="eventrix-enter eventrix-app-canvas min-h-screen p-3 text-foreground md:p-5">
      <div className="eventrix-app-frame mx-auto flex min-h-[calc(100vh-40px)] max-w-[1600px] overflow-hidden rounded-[28px]">
        {mobileOpen && <button aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="eventrix-drawer-backdrop fixed inset-0 z-20 lg:hidden" />}
        <aside id="eventrix-navigation" aria-label="Workspace navigation" className={`eventrix-sidebar ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-30 flex w-[250px] shrink-0 flex-col border-r px-5 py-7 transition-transform duration-300 ease-out lg:static lg:translate-x-0`}>
          <div className="flex items-center justify-between px-2">
            <button onClick={() => navigate('Overview')} aria-label="EVENTRIX home" className="flex items-center gap-2.5">
              <BrandMark />
              <span className="text-[17px] font-bold tracking-[-0.07em]">EVENTRIX<span className="text-primary">.</span></span>
            </button>
            <button aria-label="Close menu" onClick={() => setMobileOpen(false)} className="lg:hidden"><X size={20} /></button>
          </div>
          <div className="mt-12 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Workspace</div>
          <nav aria-label="Main navigation" className="mt-3 flex flex-col gap-1">
            {nav.map(({ label, icon: Icon, accent }) => (
              <button key={label} onClick={() => navigate(label)} aria-current={view === label ? 'page' : undefined} className={`eventrix-nav-item ${accent} flex h-11 items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium transition ${view === label ? 'eventrix-nav-active' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}>
                <Icon className="eventrix-nav-icon shrink-0" size={18} strokeWidth={1.7} />
                <span className="whitespace-nowrap">{label}</span>
                {view === label && <span className="eventrix-nav-dot ml-auto size-1.5 shrink-0 rounded-full" />}
              </button>
            ))}
          </nav>
          <div className="mt-auto pt-10">
            <div className="eventrix-sidebar-promo rounded-[20px] p-4">
              <div className="flex size-9 items-center justify-center rounded-xl bg-card text-primary"><Sparkles size={17} /></div>
              <p className="mt-4 text-sm font-semibold leading-5">A little more prepared.<br />A lot more confident.</p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">Make your next event your best one yet.</p>
              <button onClick={() => navigate('Create Event')} className="eventrix-promo-action mt-4 inline-flex items-center gap-1 text-xs font-semibold">Get started <ArrowUpRight size={13} /></button>
            </div>
            <div className="mt-6 flex items-center gap-3 px-2">
              <div className="flex size-9 items-center justify-center rounded-full bg-accent text-xs font-bold text-primary">{displayName.charAt(0).toUpperCase()}</div>
              <div><p className="text-xs font-semibold">{displayName}</p><p className="mt-0.5 text-[11px] text-muted-foreground">Your planning space</p></div>
            </div>
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="eventrix-topbar flex h-[78px] items-center justify-between gap-4 border-b border-border px-5 md:px-9">
            <div className="flex min-w-0 items-center gap-4">
              <button aria-label="Open navigation" aria-controls="eventrix-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className="rounded-xl p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground lg:hidden"><Menu size={20} /></button>
              <div className="hidden text-sm text-muted-foreground sm:block">Workspace <span className="mx-2 text-border">/</span> <span className="font-medium text-foreground">{view}</span></div>
            </div>
            <div className="flex items-center gap-3 md:gap-5">
              <button
                type="button"
                aria-label={theme === 'dark' ? 'Switch to Light Glass theme' : 'Switch to Dark Premium theme'}
                title={theme === 'dark' ? 'Light Glass' : 'Dark Premium'}
                onClick={() => changeTheme(theme === 'dark' ? 'light' : 'dark')}
                className="flex size-10 items-center justify-center rounded-full border border-border text-foreground transition hover:bg-secondary"
              >
                {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              <div className="relative hidden md:block">
                <label className="sr-only" htmlFor="workspace-search">Search navigation</label>
                <Search size={16} className="pointer-events-none absolute left-3 top-3 text-muted-foreground" />
                <input id="workspace-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search workspace" className="h-10 w-52 rounded-full border border-border bg-secondary pl-10 pr-4 text-xs outline-none focus:border-primary" />
                {query && <div className="absolute right-0 top-12 z-10 w-56 rounded-2xl border border-border bg-card p-2 shadow-lg">{matchingNav.length ? matchingNav.map(item => <button key={item.label} onClick={() => { navigate(item.label); setQuery('') }} className="block w-full rounded-xl p-3 text-left text-sm hover:bg-secondary">{item.label}</button>) : <p className="p-3 text-xs text-muted-foreground">No matching navigation</p>}</div>}
              </div>
              <div className="relative">
                <button aria-label="Notifications" aria-expanded={notifications} onClick={() => setNotifications(!notifications)} className="flex size-10 items-center justify-center rounded-full border border-border text-foreground transition hover:bg-secondary"><Bell size={17} /></button>
                {notifications && <div className="absolute right-0 top-12 z-10 w-60 rounded-2xl border border-border bg-card p-4 shadow-lg"><p className="text-sm font-semibold">Notifications</p><p className="mt-2 text-xs leading-5 text-muted-foreground">No notifications yet. Agent updates will appear in your workspace.</p></div>}
              </div>
              <div ref={profileMenuRef} className="relative border-l border-border pl-3 md:pl-5">
                <button
                  ref={profileTriggerRef}
                  type="button"
                  aria-label="Open profile options"
                  aria-haspopup="menu"
                  aria-expanded={profileMenuOpen}
                  aria-controls="profile-settings-menu"
                  onClick={() => setProfileMenuOpen(open => !open)}
                  className="flex items-center gap-2 rounded-full p-1.5 text-left transition hover:bg-secondary focus-visible:outline-offset-2"
                >
                  <span className="flex size-9 items-center justify-center rounded-full bg-accent text-xs font-semibold text-primary">{displayName.charAt(0).toUpperCase()}</span>
                  <span className="hidden max-w-32 truncate text-xs font-semibold sm:inline">{displayName}</span>
                  <ChevronDown size={14} className={`shrink-0 text-muted-foreground transition-transform ${profileMenuOpen ? 'rotate-180' : ''}`} />
                </button>
                {profileMenuOpen && <div id="profile-settings-menu" role="menu" aria-label="Profile settings" onKeyDown={event => {
                  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
                  if (items.length === 0) return
                  const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement)
                  const nextIndex = event.key === 'ArrowDown'
                    ? (currentIndex + 1) % items.length
                    : event.key === 'ArrowUp'
                      ? (currentIndex - 1 + items.length) % items.length
                      : event.key === 'Home'
                        ? 0
                        : event.key === 'End'
                          ? items.length - 1
                          : -1
                  if (nextIndex >= 0) {
                    event.preventDefault()
                    items[nextIndex]?.focus()
                  }
                }} className="eventrix-menu-panel absolute right-0 top-[calc(100%+0.5rem)] z-50 w-56 rounded-2xl border border-border p-2">
                  <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Your account</p>
                  <button role="menuitem" onClick={() => navigate('Settings')} className="eventrix-menu-item w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium">Change name</button>
                  <button role="menuitem" onClick={() => navigate('Settings')} className="eventrix-menu-item w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium">Settings</button>
                </div>}
              </div>
            </div>
          </header>
          <main className="eventrix-main-panel px-5 py-8 md:px-9 md:py-10 xl:px-12">
            {storageNotice && <p role="status" className="eventrix-enter mx-auto mb-5 max-w-[1320px] rounded-xl bg-secondary px-4 py-3 text-xs text-muted-foreground">{storageNotice}</p>}
            {view === 'Create Event'
              ? loading
                ? <PlanningLoading />
                : <EventForm onSubmit={submit} onBack={() => navigate('Overview')} loading={loading} error={error} />
              : loading
                ? <PlanningLoading />
                : view === 'Overview'
                  ? <Overview onCreate={() => navigate('Create Event')} onWorkspace={() => navigate('Planning Workspace')} input={input} plan={plan} userName={displayName} />
                  : view === 'Planning Workspace' && plan && input
                    ? <Results plan={plan} input={input} onCreate={() => navigate('Create Event')} />
                    : view === 'My Events' && plan && input
                      ? <Overview onCreate={() => navigate('Create Event')} onWorkspace={() => navigate('Planning Workspace')} input={input} plan={plan} userName={displayName} />
                        : view === 'Settings'
                          ? <SettingsPage displayName={displayName} theme={theme} onThemeChange={changeTheme} onSaveName={saveDisplayName} />
                      : <div className="mx-auto max-w-5xl">
                        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Your workspace</p>
                        <h1 className="text-4xl font-semibold tracking-[-0.05em]">{view}<span className="text-primary">.</span></h1>
                          <p className="mt-3 text-sm text-muted-foreground">Your plans will appear here once they are generated.</p>
                          <div className="eventrix-card mt-8 flex min-h-72 flex-col items-center justify-center rounded-[24px] border-dashed p-8 text-center">
                            <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary"><CalendarDays size={21} /></span>
                            <h2 className="mt-5 text-lg font-semibold">A blank canvas for great ideas</h2>
                            <p className="mt-2 max-w-xs text-sm leading-6 text-muted-foreground">Start with an event and we’ll help you prepare for what’s next.</p>
                            <button onClick={() => navigate('Create Event')} className="mt-5 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Create Event</button>
                        </div>
                      </div>}
          </main>
          <footer className="flex flex-wrap items-center justify-between gap-2 px-5 pb-7 pt-2 text-[11px] text-muted-foreground md:px-9 xl:px-12">
            <span>© EVENTRIX · Plan Smart. Challenge Everything. Execute Better.</span>
            <span className="flex items-center gap-1.5"><CircleHelp size={13} /> {hasAttempted ? 'Plans are available for this session' : 'Made for better planning'}</span>
          </footer>
        </div>
      </div>
    </div>
  )
}
