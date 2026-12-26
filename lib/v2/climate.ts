/**
 * What the campfire is doing to the page. The fire writes it and the falling
 * snow reads it, so the snow never has to load the fire's code.
 */
export type Climate = {
  /** 0 to 1. How bright the fire burns right now. */
  flame: number
  /** 0 to 1. How far its warmth has spread. At 1 it covers the window. */
  heat: number
  /** The fire's position in the window. */
  x: number
  y: number
  /** The campfire's own gusts, by horizontal position. */
  gust: (x: number) => number
  /** The gentler wind that comes with the snow, fire or no fire. */
  breeze: (x: number) => number
}

const still = (): number => 0

export const climate: Climate = { flame: 0, heat: 0, x: 0, y: 0, gust: still, breeze: still }

/** Wind strength at a horizontal position, 0 when the air is still. */
export const windAt = (x: number): number => climate.gust(x) + climate.breeze(x)

export function calmClimate(): void {
  climate.gust = still
}

export function coolClimate(): void {
  climate.flame = 0
  climate.heat = 0
  calmClimate()
}

const COLD = /\b(chilly|cold|freezing|frozen|brr+|camp ?fire|bonfire)\b/i
const OUT = /\b(put (it|the fire) out|douse|extinguish|snuff|too (hot|warm))\b/i

/** Someone asking how to build a snowman. */
export const asksForSnowman = (line: string): boolean => /\bsnow ?m[ae]n\b/i.test(line)

/** Reads a line typed into the terminal as a request about the fire. */
export function fireRequest(line: string): 'light' | 'out' | null {
  if (OUT.test(line)) return 'out'
  return COLD.test(line) ? 'light' : null
}

/** The lines the terminal lists as easter eggs and offers to finish. */
export const WEATHER_LINES: Record<string, string> = {
  "it's chilly": 'light a campfire',
  'put it out': 'put out the campfire',
  snowman: 'build one when it snows',
}

/** What is left to type of a weather line, or null if `typed` starts none of them. */
export function finishWeather(typed: string): { full: string; suffix: string } | null {
  const start = typed.toLowerCase().replace(/’/g, "'")
  if (start.length < 2) return null
  for (const full of Object.keys(WEATHER_LINES)) {
    if (start === full) return null
    if (full.startsWith(start)) return { full, suffix: full.slice(start.length) }
    // "its chilly" is one apostrophe short.
    const bare = full.replace("'", '')
    if (bare !== start && bare.startsWith(start)) return { full, suffix: full.slice(start.length + 1) }
  }
  return null
}

const SPELLINGS = ['chilly', 'freezing', 'campfire', 'bonfire', 'snowman', 'extinguish']

const swapped = (a: string, b: string, i: number): boolean =>
  a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)

/** One letter wrong, missing, extra, or swapped with its neighbor. */
function oneSlip(a: string, b: string): boolean {
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || swapped(a, b, i)
}

/** Fixes a one-letter typo in a line about the fire or the snowman. Other lines come back unchanged. */
export function fixWeatherTypo(line: string): string {
  if (fireRequest(line) || asksForSnowman(line)) return line
  if (oneSlip(line.toLowerCase(), 'put it out')) return 'put it out'
  return line.replace(/[a-z]+/gi, (word) => {
    const w = word.toLowerCase()
    // "cold" is one letter from "code" and "gold", so only swapped letters count.
    if (w === 'clod' || w === 'codl' || w === 'ocld') return 'cold'
    return SPELLINGS.find((right) => oneSlip(w, right)) ?? word
  })
}
