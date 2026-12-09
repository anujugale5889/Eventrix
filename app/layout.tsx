import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { EVENTRIX_THEME_KEY } from '@/lib/theme'
import './globals.css'

export const metadata: Metadata = {
  title: 'EVENTRIX — Plan for what matters',
  description: 'Plan smart, challenge everything, and execute better with EVENTRIX.',
}

export const viewport: Viewport = { themeColor: '#f4f6fa' }

const themeBootstrap = `try {
  const savedTheme = localStorage.getItem('${EVENTRIX_THEME_KEY}')
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.dataset.theme = savedTheme
  }
} catch {}`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="bg-background" data-theme="light" suppressHydrationWarning><body className="font-sans antialiased"><Script id="eventrix-theme-bootstrap" strategy="beforeInteractive">{themeBootstrap}</Script>{children}</body></html>
}
