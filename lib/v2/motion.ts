import { flushSync } from 'react-dom'

// The site always animates, whatever the device's reduced-motion setting says.
// The motion switch in settings is the way to turn it off.
let moving = true
const listeners = new Set<() => void>()

export const motionOff = (): boolean => !moving

export function setMotion(on: boolean): void {
  if (moving === on) return
  moving = on
  document.body.classList.toggle('no-motion', !on)
  listeners.forEach((listener) => listener())
}

/** Runs `listener` whenever the switch is flipped. Returns a function that stops it. */
export function onMotionChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const ease = (p: number): number => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)

let stopFollowing: (() => void) | null = null

/**
 * Scroll on every frame while the page is changing height. A newer call, or the
 * visitor scrolling or typing, always takes over.
 */
function follow(ms: number, scrollTopAt: (progress: number) => number): void {
  stopFollowing?.()
  const cancel = new AbortController()
  const start = performance.now()
  const stop = (event?: Event): void => {
    // The key press that started this scroll may still be on its way up to the window.
    if (event && event.timeStamp < start) return
    cancel.abort()
  }
  stopFollowing = stop
  for (const type of ['wheel', 'touchstart', 'keydown']) {
    window.addEventListener(type, stop, { passive: true, signal: cancel.signal })
  }
  const step = (now: number): void => {
    if (cancel.signal.aborted) return
    const progress = ms ? Math.min(1, Math.max(0, (now - start) / ms)) : 1
    window.scrollTo({ top: scrollTopAt(progress), behavior: 'instant' })
    if (progress < 1) requestAnimationFrame(step)
    else stop()
  }
  step(start) // right away, so the first painted frame is already in place
}

/**
 * Glide a row to `gap` px below the top of the window. This eases where the row
 * sits on screen, so rows folding or unfolding above it never make it jump.
 */
export function glideToRow(row: HTMLElement, gap: number): void {
  const from = row.getBoundingClientRect().top
  follow(motionOff() ? 0 : 720, (p) =>
    window.scrollY + row.getBoundingClientRect().top - (from + (gap - from) * ease(p)))
}

/** Glide the page. The browser's own smooth scrolling jumps when the device turns animations off. */
export function glideTo(top: number): void {
  const from = window.scrollY
  follow(motionOff() ? 0 : 600, (p) => from + (top - from) * ease(p))
}

/** Apply a theme change that spreads out from the control that was pressed. */
export function revealFrom(origin: HTMLElement, apply: () => void): void {
  if (!document.startViewTransition || motionOff()) return apply()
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
