type Streak = { y: number; delay: number; speed: number; length: number; phase: number; loopAt: number }
type Gust = { start: number; power: number; streaks: Streak[] }

export type Wind = {
  step: (dt: number) => void
  /** Blows one gust. `through` sends an extra streak past a point, such as the fire. */
  blow: (power: number, streaks: number, through?: { x: number; y: number }) => void
  /** Strength at a horizontal position, 0 when the air is still. */
  at: (x: number) => number
  /** Seconds since the current gust began, or Infinity in still air. */
  age: () => number
  draw: (g: CanvasRenderingContext2D, strength: number, ink: (x: number, y: number) => string) => void
}

const GUST_SECONDS = 2.7
const GONE_AFTER = 5
const LOOP_RADIUS = 23
const random = (min: number, max: number): number => min + Math.random() * (max - min)

/** Typed gusts that cross the window from left to right. */
export function createWind(): Wind {
  let time = 0
  let gust: Gust | null = null

  const alongStreak = (streak: Streak, distance: number): [number, number] => {
    const ring = Math.PI * 2 * LOOP_RADIUS
    const wave = (x: number): number => streak.y + Math.sin(x * 0.009 + streak.phase) * 13
    if (distance < streak.loopAt) return [distance, wave(distance)]
    if (distance < streak.loopAt + ring) {
      const angle = (distance - streak.loopAt) / LOOP_RADIUS
      return [streak.loopAt + LOOP_RADIUS * Math.sin(angle), wave(streak.loopAt) - LOOP_RADIUS * (1 - Math.cos(angle))]
    }
    return [distance - ring, wave(distance - ring)]
  }

  return {
    step(dt) {
      time += dt
      if (gust && time - gust.start > GONE_AFTER) gust = null
    },
    blow(power, count, through) {
      const streaks: Streak[] = Array.from({ length: count }, (_, i) => ({
        y: (i + random(0.2, 0.8)) * window.innerHeight / count,
        delay: random(0, 1.1), speed: random(520, 760), length: random(190, 360), phase: random(0, 6),
        loopAt: Math.random() < 0.7 ? random(0.2, 0.8) * window.innerWidth : Infinity,
      }))
      if (through) streaks.push({ y: through.y, delay: 0.1, speed: 640, length: 330, phase: 0, loopAt: through.x + 95 })
      gust = { start: time, power, streaks }
    },
    at(x) {
      if (!gust) return 0
      const progress = (time - gust.start - x / window.innerWidth * 0.9) / GUST_SECONDS
      if (progress <= 0 || progress >= 1) return 0
      return Math.sin(Math.PI * progress ** 0.7) ** 1.4 * gust.power * (0.82 + 0.18 * Math.sin(time * 13))
    },
    age: () => gust ? time - gust.start : Infinity,
    draw(g, strength, ink) {
      if (!gust) return
      for (const streak of gust.streaks) {
        const head = (time - gust.start - streak.delay) * streak.speed
        const seen = new Set<string>()
        for (let back = 0; back < streak.length && back <= head; back += 5) {
          const [x, y] = alongStreak(streak, head - back)
          const [x2, y2] = alongStreak(streak, head - back + 4)
          const col = Math.round(x / 8)
          const row = Math.round(y / 13)
          const key = `${col},${row}`
          if (seen.has(key)) continue
          seen.add(key)
          const angle = Math.atan2(y2 - y, x2 - x)
          const steep = Math.abs(Math.sin(angle))
          const char = steep < 0.42 ? ((col + row) % 3 ? '~' : '-')
            : steep > 0.9 ? (y2 < y ? ')' : '(')
            : Math.sin(angle) * Math.cos(angle) > 0 ? '\\' : '/'
          g.globalAlpha = (1 - back / streak.length) ** 1.1 * strength
          g.fillStyle = ink(x, y)
          g.fillText(char, col * 8, row * 13)
        }
      }
      g.globalAlpha = 1
    },
  }
}
