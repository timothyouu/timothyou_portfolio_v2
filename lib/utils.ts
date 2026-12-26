import { glideTo } from './v2/motion'

/** Smooth-scroll to an element by ID with a configurable top offset (px). */
export function scrollToElement(id: string, offset = 24) {
  const el = document.getElementById(id)
  if (el) glideTo(el.getBoundingClientRect().top + window.scrollY - offset)
}

/** Capitalize the first letter of every word. */
export function titleCase(str: string): string {
  return str.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
}
