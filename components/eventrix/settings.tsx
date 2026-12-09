'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Check, Sun, UserRound } from 'lucide-react'
import { normalizeDisplayName } from '@/lib/profile'
import type { EventrixTheme } from '@/lib/theme'

type SettingsPageProps = {
  displayName: string
  theme: EventrixTheme
  onThemeChange: (theme: EventrixTheme) => void
  onSaveName: (name: string) => boolean
}

export function SettingsPage({ displayName, theme, onThemeChange, onSaveName }: SettingsPageProps) {
  const [name, setName] = useState(displayName)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => setName(displayName), [displayName])

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedName = normalizeDisplayName(name)
    if (!normalizedName) {
      setError('Enter a name between 1 and 40 characters.')
      setStatus('')
      return
    }

    setName(normalizedName)
    setError('')
    setStatus(onSaveName(normalizedName)
      ? 'Your name has been updated.'
      : 'Your name is updated for this session, but could not be saved in this browser.')
  }

  return (
    <div className="mx-auto max-w-[1120px]">
      <div className="mb-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Your workspace / Settings</p>
        <h1 className="text-4xl font-semibold tracking-[-0.055em] md:text-[44px]">Preferences<span className="text-primary">.</span></h1>
        <p className="mt-2 text-sm text-muted-foreground">Personalize your planning space. Your preferences stay in this browser.</p>
      </div>

      <section aria-labelledby="appearance-heading" className="eventrix-card rounded-[24px] p-6 md:p-8">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary"><Sun size={19} /></span>
          <div>
            <h2 id="appearance-heading" className="font-semibold tracking-tight">Appearance</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">Switch between the two EVENTRIX themes instantly.</p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <button
            type="button"
            aria-pressed={theme === 'light'}
            onClick={() => onThemeChange('light')}
            className="eventrix-card eventrix-theme-choice rounded-2xl p-4 text-left transition focus-visible:outline-offset-4"
          >
            <div className="theme-preview-light flex h-28 gap-2 overflow-hidden rounded-xl border border-border p-3">
              <span className="w-1/5 rounded-lg bg-white/80" />
              <span className="flex-1 rounded-lg bg-white/90 p-2">
                <span className="block h-3 w-2/5 rounded-full bg-blue-500/80" />
                <span className="mt-3 block h-12 rounded-lg bg-blue-100/90" />
              </span>
            </div>
            <span className="mt-4 flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-semibold">Light Glass</span>
                <span className="mt-1 block text-xs text-muted-foreground">Soft surfaces, frosted cards, and calm blue accents.</span>
              </span>
              {theme === 'light' && <Check size={18} className="shrink-0 text-primary" aria-hidden="true" />}
            </span>
          </button>
          <button
            type="button"
            aria-pressed={theme === 'dark'}
            onClick={() => onThemeChange('dark')}
            className="eventrix-card eventrix-theme-choice rounded-2xl p-4 text-left transition focus-visible:outline-offset-4"
          >
            <div className="theme-preview-dark flex h-28 gap-2 overflow-hidden rounded-xl border border-border p-3">
              <span className="w-1/5 rounded-lg bg-white/10" />
              <span className="flex-1 rounded-lg bg-white/10 p-2">
                <span className="block h-3 w-2/5 rounded-full bg-blue-300" />
                <span className="mt-3 block h-12 rounded-lg bg-gradient-to-br from-blue-500/60 to-slate-400/50" />
              </span>
            </div>
            <span className="mt-4 flex items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-semibold">Dark Premium</span>
                <span className="mt-1 block text-xs text-muted-foreground">Charcoal surfaces, vivid gradients, and subtle glow.</span>
              </span>
              {theme === 'dark' && <Check size={18} className="shrink-0 text-primary" aria-hidden="true" />}
            </span>
          </button>
        </div>
        <p role="status" className="sr-only">{theme === 'dark' ? 'Dark Premium theme selected.' : 'Light Glass theme selected.'}</p>
      </section>

      <section aria-labelledby="profile-heading" className="eventrix-card mt-5 rounded-[24px] p-6 md:p-8">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary"><UserRound size={19} /></span>
          <div>
            <h2 id="profile-heading" className="font-semibold tracking-tight">Your profile</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">Update the name used in your dashboard greeting.</p>
          </div>
        </div>
        <form onSubmit={saveName} className="max-w-xl">
          <label htmlFor="settings-display-name" className="block text-sm font-medium">Name</label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <input
              id="settings-display-name"
              autoComplete="given-name"
              maxLength={40}
              value={name}
              onChange={event => {
                setName(event.target.value)
                setError('')
                setStatus('')
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'settings-name-error' : status ? 'settings-name-status' : undefined}
              className="h-12 min-w-0 flex-1 rounded-xl border border-input bg-card px-4 text-sm outline-none transition focus:border-primary"
            />
            <button type="submit" className="eventrix-save-button h-12 rounded-full px-6 text-sm font-semibold">Save name</button>
          </div>
          {error && <p id="settings-name-error" role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
          {status && <p id="settings-name-status" role="status" className="mt-2 text-xs text-muted-foreground">{status}</p>}
        </form>
      </section>
    </div>
  )
}
