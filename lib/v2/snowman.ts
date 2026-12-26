import { windAt } from './climate'

type Stack = { x: number; balls: number[]; spin: number; fall: number; speed: number; built: boolean; hop: number; left: number }
type Held = { x: number; y: number; r: number; spin: number; lifted: boolean }
type Scene = { g: CanvasRenderingContext2D; w: number; h: number; dark: boolean; family: string }
type Hooks = {
  /** Meltwater or loose snow leaving the pile, in the terminal's own coordinates. */
  shed: (x: number, y: number, kind: 'water' | 'snow') => void
  onBuilt: () => void
}

export type SnowYard = {
  /** Snowballs and snowmen need a clear terminal. Its text would land on top of them. */
  setClear: (on: boolean) => void
  hover: (x: number, y: number) => 'grab' | 'pointer' | null
  /** True when there was snow to take hold of. */
  press: (x: number, y: number) => boolean
  move: (x: number, y: number) => void
  release: () => void
  step: (dt: number, heat: number, lit: boolean, w: number, h: number) => void
  draw: (scene: Scene) => void
}

const COL = 7.8
const ROW = 9
const START = 8 // radius of a fresh handful
const MOST_STACKS = 6
const OVERLAP = 0.84 // balls sink into each other a little
const TAKE = 0.035 // rows picked up per pixel rolled
const PACK = 34 // squared radius gained per row and column of snow
const ROOMY = 580 // narrower terminals hold less snow, so each handful packs on more
const FIRESIDE = 78 // half the width of the campfire
const INK = {
  dark: { snow: '#eef3fa', water: '#8fc4ff', coal: '#0a0a0a', hat: '#a9a39c', stick: '#b98258', carrot: '#ff8a1f', scarf: '#ff6a5c', hint: '#8d8a88' },
  light: { snow: '#5f718b', water: '#2f6fe0', coal: '#1d2430', hat: '#2b2b2b', stick: '#7a4e30', carrot: '#d9580a', scarf: '#d3382c', hint: '#77736e' },
}

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v))
const hash = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const drift = (i: number): number => 2.5 + Math.sin(i * 0.21) * 0.7 + Math.sin(i * 0.083 + 2) * 0.6 + hash(i, 4) * 0.5

// Kept between openings, so a snowman survives a game or a closed terminal.
let ground: number[] = []
let stacks: Stack[] = []
let rolled = false
let finished = false

/** Snow piled on the terminal's floor. Drag it to roll a ball, and stack three for a snowman. */
export function createSnowYard({ shed, onBuilt }: Hooks): SnowYard {
  let held: Held | null = null
  let width = 0
  let height = 0
  let time = 0
  let clear = true
  let burning = false
  let shown = 1 // fades the balls out while the terminal has text in it

  const column = (x: number): number => clamp(Math.floor(x / width * ground.length), 0, ground.length - 1)
  const largest = (): number => clamp(height * 0.125, 18, 38)
  const tall = (balls: number[]): number => balls.reduce((sum, r, i) => sum + r * (i ? 2 * OVERLAP : 2), 0)
  /** Centre height of each ball above the floor. */
  const centres = (balls: number[]): number[] => balls.map((r, i) => tall(balls.slice(0, i)) + (i ? r * (2 * OVERLAP - 1) : r))

  const stackAt = (x: number, y: number): Stack | undefined => stacks.findLast((stack) =>
    centres(stack.balls).some((up, i) => Math.hypot(x - stack.x, y - (height - up)) < stack.balls[i] + 5))
  const overGround = (x: number, y: number): boolean => ground.length > 0 && y > height - 38 && ground[column(x)] > 0.05

  /** The next step, until a first snowman is finished. */
  const hint = (): string => {
    if (finished || held || burning) return ''
    if (!rolled) return Math.min(...ground) > 1 ? 'drag the snow to roll it' : ''
    const loose = stacks.filter((stack) => stack.balls.length === 1).length
    if (stacks.some((stack) => stack.balls.length === 2)) return loose ? 'lift the head on top' : 'roll one more for the head'
    if (loose > 1) return 'lift one ball onto another'
    return loose ? 'now roll another ball' : ''
  }

  const gather = (from: number, to: number): void => {
    if (!held) return
    const reach = held.r * 0.8
    const distance = Math.min(Math.abs(to - from), 40)
    let taken = 0
    for (let i = column(Math.min(from, to) - reach); i <= column(Math.max(from, to) + reach); i++) {
      const bite = Math.min(ground[i], distance * TAKE)
      ground[i] -= bite
      taken += bite
    }
    held.r = Math.min(largest(), Math.sqrt(held.r ** 2 + taken * PACK * clamp(ROOMY / width, 1, 2.4)))
  }

  const release = (): void => {
    if (!held) return
    const { x, y, r, spin, lifted } = held
    held = null
    const under = lifted && stacks.find((stack) => !stack.built && stack.balls.length < 3
      && Math.abs(stack.x - x) < stack.balls[0] + r * 0.6 && y < height - tall(stack.balls) * 0.55)
    if (!under) {
      stacks.push({ x, balls: [r], spin, fall: Math.max(0, height - r - y), speed: 0, built: false, hop: 0, left: 1 })
      return
    }
    // Biggest at the bottom, and each packed to suit the one below it.
    under.balls = [...under.balls, r].sort((a, b) => b - a)
    for (let i = 1; i < under.balls.length; i++) under.balls[i] = clamp(under.balls[i], under.balls[i - 1] * 0.62, under.balls[i - 1] * 0.8)
    if (under.balls.length < 3) return
    under.built = true
    finished = true
    under.hop = 1
    for (let i = 0; i < 16; i++) shed(under.x + (hash(i, time) - 0.5) * 70, height - tall(under.balls) * hash(time, i), 'snow')
    onBuilt()
  }

  return {
    setClear(on) {
      clear = on
      if (!on) release()
    },
    hover(x, y) {
      if (!clear) return null
      const stack = stackAt(x, y)
      if (stack?.built) return 'pointer'
      return stack || overGround(x, y) ? 'grab' : null
    },
    press(x, y) {
      if (!clear) return false
      const stack = stackAt(x, y)
      if (stack?.built) {
        stack.hop = 1
        return true
      }
      if (stack) {
        const up = centres(stack.balls)[stack.balls.length - 1]
        const r = stack.balls.pop() ?? START
        held = { x: stack.x, y: height - up, r, spin: stack.spin, lifted: stack.balls.length > 0 }
        if (!stack.balls.length) stacks = stacks.filter((other) => other !== stack)
        return true
      }
      if (!overGround(x, y) || stacks.length >= MOST_STACKS) return false
      held = { x, y: height - START, r: START, spin: 0, lifted: false }
      return true
    },
    move(x, y) {
      if (!held) return
      const next = clamp(x, held.r, width - held.r)
      held.lifted = y < height - held.r * 2 - 12
      if (!held.lifted) {
        gather(held.x, next)
        held.spin += (next - held.x) / held.r
        if (held.r > START + 4) rolled = true
      }
      held.x = next
      held.y = held.lifted ? Math.max(held.r, y) : height - held.r
    },
    release,
    step(dt, heat, lit, w, h) {
      time += dt
      shown = clamp(shown + (clear ? dt : -dt) * 4, 0, 1)
      if (width && w !== width) for (const stack of stacks) stack.x *= w / width
      width = w
      height = h
      burning = lit
      const count = Math.max(1, Math.round(w / COL))
      if (ground.length !== count) {
        const old = ground
        ground = Array.from({ length: count }, (_, i) => old.length ? old[Math.floor(i / count * old.length)] : lit || heat > 0.3 ? 0 : drift(i))
      }
      for (let i = 0; i < count; i++) {
        const near = clamp(heat * 2.6 - Math.abs(i / count - 0.5) * 1.2, 0, 1)
        if (lit) {
          if (ground[i] > 0 && Math.random() < near * dt * 0.5) shed((i + 0.5) * COL, h - ground[i] * ROW, 'water')
          ground[i] = Math.max(0, ground[i] - near * (0.7 + hash(i, 5) * 0.7) * dt)
        } else if (heat < 0.3) {
          // Loose snow slumps into the trail a ball leaves, and more settles on top.
          const beside = ((ground[i - 1] ?? ground[i]) + (ground[i + 1] ?? ground[i])) / 2
          ground[i] += (beside - ground[i]) * dt * 0.5 + (drift(i) - ground[i]) * dt * 0.14
        }
      }
      const thaw = lit ? heat * 9 * dt : 0
      if (held) {
        held.r -= thaw
        if (held.r < 5) held = null
        else if (!held.lifted) held.y = h - held.r
      }
      for (const stack of stacks) {
        stack.hop = Math.max(0, stack.hop - dt * 1.8)
        if (lit && stack.balls.length) {
          // Shuffles off the campfire, so it is not hidden while the snow melts.
          const side = stack.x < w / 2 ? -1 : 1
          const goal = w / 2 + side * Math.min(FIRESIDE + stack.balls[0], w / 2 - stack.balls[0])
          const step = clamp((goal - stack.x) * side, 0, 110 * dt) * side
          stack.x += step
          if (!stack.built) stack.spin += step / stack.balls[0]
        }
        if (stack.fall > 0) {
          stack.speed += 1500 * dt
          stack.fall = Math.max(0, stack.fall - stack.speed * dt)
        }
        if (thaw && stack.balls.length && Math.random() < dt * 14 * heat) {
          const i = Math.floor(Math.random() * stack.balls.length)
          shed(stack.x + (Math.random() * 2 - 1) * stack.balls[i] * 0.8, h - centres(stack.balls)[i], 'water')
        }
        stack.balls = stack.balls.map((r) => r - thaw).filter((r) => r > 3)
        // The hat and carrot are left in the puddle until snow covers them again.
        if (!stack.balls.length) stack.left -= stack.built ? (lit ? 0 : dt / 4) : 1
      }
      stacks = stacks.filter((stack) => stack.left > 0)
    },
    draw({ g, w, h, dark, family }) {
      const ink = dark ? INK.dark : INK.light
      const cell = COL * 0.9
      g.clearRect(0, 0, w, h)
      g.textAlign = 'center'
      const type = (text: string, x: number, y: number, color: string, alpha = 1, back?: string): void => {
        g.globalAlpha = alpha * shown
        for (let i = 0; i < text.length; i++) {
          if (text[i] === ' ') continue
          const at = x + (i - (text.length - 1) / 2) * cell
          if (back) {
            g.fillStyle = back
            g.fillRect(at - cell / 2 - 0.5, y - 9, cell + 1, 11)
          }
          g.fillStyle = color
          g.fillText(text[i], at, y)
        }
      }
      const body = dark ? '#12151a' : '#e4eaf3'
      // Coal is dark, so on a dark theme its cells are inverted, like selected text.
      const coalBack = dark ? ink.snow : body

      const ball = (x: number, y: number, r: number, spin: number): void => {
        // A backing disc keeps the pile and other balls from showing through.
        g.globalAlpha = shown
        g.fillStyle = body
        g.beginPath()
        g.arc(x, y, r, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = ink.snow
        g.font = `600 11px ${family}`
        const rows = Math.ceil(r / ROW)
        const cols = Math.ceil(r / cell)
        for (let row = -rows; row <= rows; row++) {
          for (let col = -cols; col <= cols; col++) {
            const u = col * cell / r
            const v = row * ROW / r
            const far = Math.hypot(u, v)
            if (far > 1) continue
            const light = clamp(0.74 - u * 0.16 - v * 0.26, 0, 1)
            // Marks fixed to the surface, so the ball is seen to turn.
            const a = u * Math.cos(spin) + v * Math.sin(spin)
            const b = v * Math.cos(spin) - u * Math.sin(spin)
            const mark = hash(Math.round(a * 3.2), Math.round(b * 3.2))
            const tone = clamp((dark ? light : 1 - light * 0.8) + (far > 0.8 ? 0.2 : 0) + (mark - 0.5) * 0.5, 0, 0.999)
            g.globalAlpha = ((dark ? 0.42 : 0.6) + tone * (dark ? 0.58 : 0.4)) * shown
            g.fillText('.:-+*%#@'[Math.floor(tone * 8)], x + col * cell, y + row * ROW + 4)
          }
        }
      }

      const dress = (stack: Stack, base: number): void => {
        const [bottom = 0, middle = 0, head = 0] = stack.balls
        const [, midUp = 0, headUp = 0] = centres(stack.balls)
        const x = stack.x
        const sway = windAt(x) * 3
        const top = base - tall(stack.balls)
        const alpha = clamp(stack.left, 0, 1)
        g.font = `700 12px ${family}`
        if (middle > 9) {
          const y = base - midUp
          type('\\_', x - middle - 9, y - 4, ink.stick)
          type('_/', x + middle + 9, y - 4 - Math.sin(time * 9) * 5 * stack.hop, ink.stick)
          for (const dy of [-6, 6]) type('o', x, y + dy + 4, ink.coal, 1, coalBack)
        } else {
          type('\\_', x - 34, base - 2, ink.stick, alpha)
          type('_/', x + 34, base - 2, ink.stick, alpha)
        }
        if (head > 9) {
          const y = base - headUp
          type(stack.hop > 0.1 ? '^ ^' : 'o o', x, y, ink.coal, 1, coalBack)
          type('=>', x + 5, y + 11, ink.carrot, 1, body)
          type('~'.repeat(Math.max(3, Math.round(head * 2 / cell))), x + sway, y + head * 0.86 + 6, ink.scarf, 1, body)
        } else {
          type('=>', x + 14, base - 3, ink.carrot, alpha)
        }
        const hatY = top + 5 - Math.sin(stack.hop * Math.PI) * 12
        type('_______', x + sway, hatY - (bottom ? 0 : 5), ink.hat, alpha)
        type('|###|', x + sway, hatY - 1 - (bottom ? 0 : 5), ink.hat, alpha)
        type('|###|', x + sway, hatY - 11 - (bottom ? 0 : 5), ink.hat, alpha)
        type('___', x + sway, hatY - 20 - (bottom ? 0 : 5), ink.hat, alpha)
      }

      for (const stack of stacks) {
        const base = h - stack.fall
        if (stack.built && (stack.balls[0] ?? 0) < 24) {
          g.font = `500 12px ${family}`
          type('.~-~~-~~~-~~-~.', stack.x, h - 2, ink.water, 0.7 * clamp(stack.left, 0, 1))
        }
        const up = centres(stack.balls)
        stack.balls.forEach((r, i) => ball(stack.x, base - up[i], r, stack.spin + i))
        if (stack.built) dress(stack, base)
      }

      // The pile is drawn last, so everything sits in the snow.
      g.fillStyle = ink.snow
      g.font = `500 12px ${family}`
      for (let i = 0; i < ground.length; i++) {
        for (let row = 0; row < ground[i]; row++) {
          const left = ground[i] - row
          g.globalAlpha = left < 1 ? 0.35 + left * 0.45 : 0.85
          const char = left < 0.3 ? '.' : left < 0.55 ? ':' : left < 1 ? '*' : '*%#'[Math.floor(hash(i, row) * 3)]
          g.fillText(char, (i + 0.5) * w / ground.length, h - 2 - row * ROW)
        }
      }
      if (held) ball(held.x, held.y, held.r, held.spin)
      const next = hint()
      if (next) {
        g.font = `600 12px ${family}`
        type(next, w / 2, h - Math.max(44, ...stacks.map((stack) => tall(stack.balls) + 14)), ink.hint)
      }
      g.globalAlpha = 1
    },
  }
}
