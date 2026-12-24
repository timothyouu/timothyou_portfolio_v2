import { flushSync } from 'react-dom'

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

let stopFollowing: (() => void) | null = null

/**
 * Scroll on every frame while the page is changing height. A newer call, or the
 * visitor scrolling or typing, always takes over.
 */
function follow(ms: number, scrollTopAt: (progress: number) => number): void {
  stopFollowing?.()
  const cancel = new AbortController()
  const stop = (): void => cancel.abort()
  stopFollowing = stop
  for (const type of ['wheel', 'touchstart', 'keydown']) {
    window.addEventListener(type, stop, { passive: true, signal: cancel.signal })
  }
  const start = performance.now()
  const step = (now: number): void => {
    if (cancel.signal.aborted) return
    const progress = ms ? Math.min(1, Math.max(0, (now - start) / ms)) : 1
    window.scrollTo({ top: scrollTopAt(progress), behavior: 'instant' })
    if (progress < 1) requestAnimationFrame(step)
    else stop()
  }
  requestAnimationFrame(step)
}

/** Keep a row where it was on screen while something above it collapses. */
export function holdRow(row: HTMLElement, top: number): void {
  follow(prefersReducedMotion() ? 0 : 520, () => window.scrollY + row.getBoundingClientRect().top - top)
}

/** Glide to a row that is still unfolding, aiming at its live position. */
export function glideToRow(row: HTMLElement, gap: number): void {
  const from = window.scrollY
  follow(prefersReducedMotion() ? 0 : 720, (p) => {
    const eased = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
    return from + (row.getBoundingClientRect().top + window.scrollY - gap - from) * eased
  })
}

/** Apply a theme change that spreads out from the control that was pressed. */
export function revealFrom(origin: HTMLElement, apply: () => void): void {
  if (!document.startViewTransition || prefersReducedMotion()) return apply()
  const box = origin.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  document.documentElement.classList.add('theme-reveal')
  const transition = document.startViewTransition(() => flushSync(apply))
  transition.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 620, easing: 'cubic-bezier(.45,0,.15,1)', pseudoElement: '::view-transition-new(root)' },
    )
  }).catch(() => { /* a newer change skipped this one */ })
  transition.finished.finally(() => document.documentElement.classList.remove('theme-reveal'))
}
