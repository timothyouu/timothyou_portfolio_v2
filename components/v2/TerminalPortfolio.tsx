'use client'

import { lazy, Suspense, useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useTweaks, type Tweaks } from './useTweaks'
import Home from './Home'
import Footer from './Footer'
import About from './About'
import type { TerminalApi } from './Terminal'
import VersionToggle from './VersionToggle'
import { scrollToElement } from '@/lib/utils'
import { glideTo, setMotion } from '@/lib/v2/motion'
import { isHolidaySeason } from '@/lib/v2/season'

const Terminal = lazy(() => import('./Terminal'))
const SettingsPanel = lazy(() => import('./SettingsPanel'))
const Snow = lazy(() => import('./Snow'))
const HolidayLights = lazy(() => import('./HolidayLights'))

type TerminalState = 'unopened' | 'open' | 'closed'
type Navigation =
  | { kind: 'scroll'; id: string | null }
  | { kind: 'project'; title: string }

const FONT_STACKS: Record<string, string> = {
  'JetBrains Mono': 'var(--font-jetbrains-mono), ui-monospace, Menlo, monospace',
  'IBM Plex Mono': 'var(--font-ibm-plex-mono), ui-monospace, Menlo, monospace',
  'Fira Code': 'var(--font-fira-code), ui-monospace, Menlo, monospace',
  'Space Mono': 'var(--font-space-mono), ui-monospace, Menlo, monospace',
}

export default function TerminalPortfolio() {
  const [t, setTweak] = useTweaks()

  // Add v2 body class for scoped CSS
  useEffect(() => {
    document.body.classList.add('v2')
    return () => document.body.classList.remove('v2')
  }, [])

  // Apply tweaks to the document
  useEffect(() => {
    // Write to <body>, not <html>: the theme/font CSS vars are declared on
    // `body.v2`, and a value set directly on body shadows anything inherited
    // from <html>. Setting these on the documentElement had no effect.
    const root = document.body
    const stack = FONT_STACKS[t.font] || FONT_STACKS['JetBrains Mono']
    root.style.setProperty('--mono', stack)
    root.style.setProperty('--display', stack)
    root.style.setProperty('--ascii-size', t.asciiSize + 'px')
    document.body.classList.toggle('dark', t.theme === 'dark')
    document.body.classList.toggle('no-blink', !t.cursorBlink)
    const revealMode = t.hoverReveal === 'ascii' ? 'ascii' : 'realistic'
    document.body.classList.toggle('reveal-realistic', revealMode === 'realistic')
    document.body.classList.remove('no-reveal')
  }, [t.font, t.asciiSize, t.theme, t.cursorBlink, t.hoverReveal])

  useEffect(() => setMotion(t.motion), [t.motion])

  const [version, setVersion] = useState<'v1' | 'v2'>('v2')
  const [page, setPage] = useState<string>('home')
  const [navigation, setNavigation] = useState<Navigation | null>(null)

  // Read persisted version + URL hash after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const h = window.location.hash || ''
    if (h.includes('v1')) {
      setVersion('v1')
    } else {
      try {
        const stored = localStorage.getItem('portfolio-version')
        if (stored === 'v1' || stored === 'v2') setVersion(stored)
      } catch {}
      if (h.replace('#', '') === 'about') setPage('about')
    }
  }, [])

  const [terminalState, setTerminalState] = useState<TerminalState>('unopened')
  const [settingsOpen, setSettingsOpen] = useState(false)

  // The date is checked after mount because the page itself is prerendered.
  const [holidaySeason, setHolidaySeason] = useState(false)
  useEffect(() => setHolidaySeason(isHolidaySeason()), [])

  // Navigate to v1 when version switches
  const router = useRouter()
  useEffect(() => {
    if (version === 'v1') router.push('/v1')
  }, [version, router])

  // Command API the terminal talks to
  const api: TerminalApi = useMemo(() => ({
    goTo: (p) => setPage(p === 'about' ? 'about' : 'home'),
    navigate: (p, id) => {
      setPage(p === 'about' ? 'about' : 'home')
      setNavigation({ kind: 'scroll', id })
    },
    setTheme: (th) => setTweak('theme', th === 'dark' ? 'dark' : 'light'),
    setVersion: (v) => setVersion(v === 'v1' ? 'v1' : 'v2'),
    setTweak: (k, v) => setTweak(k as keyof Tweaks, v as never),
    getState: () => ({ page, theme: t.theme, version, font: t.font, asciiSize: t.asciiSize, hoverReveal: t.hoverReveal }),
    openProject: (title) => {
      setPage('home')
      setNavigation({ kind: 'project', title })
    },
    scrollTo: (id) => setNavigation({ kind: 'scroll', id }),
    close: () => setTerminalState('closed'),
  }), [page, version, t.theme, t.font, t.asciiSize, t.hoverReveal, setTweak])

  // Run after React commits the destination so a slow render cannot miss a timer.
  useEffect(() => {
    if (!navigation) return

    if (navigation.kind === 'project') {
      window.dispatchEvent(new CustomEvent('portfolio:open-project', { detail: { title: navigation.title } }))
    } else if (navigation.id) {
      scrollToElement(navigation.id)
    } else {
      glideTo(0)
    }
  }, [navigation])

  // Handle Spotify OAuth callback (?code=... in URL)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code  = params.get('code')
    const state = params.get('state')
    const error = params.get('error')
    if (!code && !error) return

    // Clean URL immediately
    let returnHash = '#about'
    try {
      returnHash = localStorage.getItem('spotify_return_hash') || '#about'
      localStorage.removeItem('spotify_return_hash')
    } catch {}
    history.replaceState(null, '', window.location.pathname + returnHash)

    if (code) {
      setPage('about')
      import('@/lib/v2/spotify')
        .then(async ({ handleCallback, fetchTopTracks }) => {
          await handleCallback(code, state)
          await fetchTopTracks(true)
        })
        .then(() => window.dispatchEvent(new CustomEvent('spotify:connected')))
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : 'Unknown error'
          console.error('[spotify] auth callback failed:', message)
          window.dispatchEvent(new CustomEvent('spotify:error', { detail: { message } }))
        })
    }
  }, [])

  // Keyboard shortcut: Cmd/Ctrl+K or backtick to toggle the terminal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target && (e.target as HTMLElement).tagName) || ''
      const typing = tag === 'INPUT' || tag === 'TEXTAREA'
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); setTerminalState((current) => current === 'open' ? 'closed' : 'open'); return
      }
      if (e.key === '`' && !typing) {
        e.preventDefault(); setTerminalState((current) => current === 'open' ? 'closed' : 'open')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Sync hash and localStorage with current version/page
  useEffect(() => {
    try { localStorage.setItem('portfolio-version', version) } catch {}
    const base = page === 'about' ? 'about' : 'home'
    if (window.location.hash.replace('#', '') !== base) {
      history.replaceState(null, '', '#' + base)
    }
  }, [version, page])

  const lights = holidaySeason && t.lights && <Suspense fallback={null}><HolidayLights /></Suspense>

  return (
    <>
      {holidaySeason && t.snow && version !== 'v1' && (
        <Suspense fallback={null}>
          <Snow />
        </Suspense>
      )}
      {version !== 'v1' && (
        <div className="shell">
          {page === 'about'
            ? <About goTo={setPage} setSettingsOpen={setSettingsOpen} lights={lights} realistic={t.hoverReveal !== 'ascii'} />
            : <Home goTo={setPage} setSettingsOpen={setSettingsOpen} lights={lights} />}
          {/* Mount Tam scans once. Keep its host attached when switching pages. */}
          <Footer />
        </div>
      )}
      <VersionToggle version={version} setVersion={setVersion} />
      {version !== 'v1' && (
        <div className="bottom-buttons">
          <button className="term-launch" onClick={() => setTerminalState('open')} title="open terminal" aria-label="Open terminal">
            <span className="glyph">&gt;_</span>
            <span>terminal</span>
            <span className="kbd">⌘K</span>
          </button>
        </div>
      )}
      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsPanel t={t} holidaySeason={holidaySeason} setTweak={setTweak} onClose={() => setSettingsOpen(false)} />
        </Suspense>
      )}
      {terminalState !== 'unopened' && (
        <Suspense fallback={null}>
          <Terminal open={terminalState === 'open'} onClose={() => setTerminalState('closed')} api={api} snow={holidaySeason && t.snow} />
        </Suspense>
      )}
    </>
  )
}
