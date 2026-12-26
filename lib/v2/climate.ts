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

const COLD = /\b(chilly|cold|freezing|frozen|brr+|campfire|bonfire)\b/i
const OUT = /\b(put (it|the fire) out|douse|extinguish|snuff|too (hot|warm))\b/i

/** Someone asking how to build a snowman. */
export const asksForSnowman = (line: string): boolean => /\bsnow ?m[ae]n\b/i.test(line)

/** Reads a line typed into the terminal as a request about the fire. */
export function fireRequest(line: string): 'light' | 'out' | null {
  if (OUT.test(line)) return 'out'
  return COLD.test(line) ? 'light' : null
}
