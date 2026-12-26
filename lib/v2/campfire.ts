import { calmClimate, climate, windAt } from './climate'
import { motionOff, onMotionChange } from './motion'
import { FULL_WINDOW, TOUCH } from './screen'
import { createSnowYard } from './snowman'
import { createWind } from './wind'

export type CampfireParts = {
  win: HTMLElement // the terminal window
  mid: HTMLElement // the part of it the fire burns in
  fire: HTMLCanvasElement
  yard: HTMLCanvasElement // snow on the terminal's floor
  front: HTMLCanvasElement
  halo: HTMLElement
  tint: HTMLElement
  aura: HTMLElement
  onSnowman: () => void
}

export type Campfire = {
  light: (on: boolean) => void
  stoke: () => void
  setSnow: (on: boolean) => void
  /** Whether the terminal is clear enough to build a snowman in. */
  setClear: (on: boolean) => void
  refresh: () => void
  destroy: () => void
}

type Layer = { el: HTMLCanvasElement; g: CanvasRenderingContext2D; w: number; h: number; scale: number }
type Drop = { x: number; y: number; v: number; life: number }
type Spark = { x: number; y: number; vx: number; vy: number; life: number; span: number; phase: number; snow: boolean }
type Puff = { x: number; y: number; life: number; phase: number; char: string }
type Box = { left: number; top: number; bottom: number; width: number; height: number; midLeft: number; midTop: number; phone: boolean }

const clamp = (v: number, min = 0, max = 1): number => Math.max(min, Math.min(max, v))
const random = (min: number, max: number): number => min + Math.random() * (max - min)
const pick = (chars: string): string => chars[Math.floor(Math.random() * chars.length)]
const ease = (v: number): number => v * v * (3 - 2 * v)

// Value noise: smooth, repeatable randomness for flames and drifts.
const hash = (x: number, y: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const noise = (x: number, y: number): number => {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = ease(x - i)
  const v = ease(y - j)
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v)
    + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}

// Coolest to hottest.
const HEAT = {
  dark: ['#5a1608', '#8f240a', '#c93b0c', '#f0600f', '#ff8a1f', '#ffb13b', '#ffd566', '#fff0b8'],
  light: ['#e9b59a', '#e58e62', '#de6430', '#d3451a', '#d9580a', '#e07a00', '#e89a00', '#f0b400'],
}
const INK = {
  dark: { snow: '#eef3fa', water: '#8fc4ff', wind: '#cfd8e6', smoke: '#8d8a88', stone: '#7a716b', warmStone: '#c98a5e', log: '#96694a' },
  light: { snow: '#7d8da3', water: '#2f6fe0', wind: '#5f6f86', smoke: '#8a8a8a', stone: '#8a837d', warmStone: '#a0663c', log: '#7a4e30' },
}
const FLAME_CHARS = " .':~+*x%#&@"
const LOGS = [
  '      __     \\\\  //     __      ',
  '     (@ )=====\\\\//=====( @)     ',
  '      ""\'===-=//\\\\=-===\'""      ',
  ' .oO(__)Oo(___)oO(__)Oo(__)Oo.  ',
]
const STONES = LOGS.length - 1

const TABLET_ZOOM = 1.3
const FIRE_FLOOR = 46 // the logs' height above the bottom of the terminal
const FLAME_COL = 7.2
const FLAME_ROW = 12
const FLAME_HALF_WIDTH = 104
const FLAME_FRAME = 1 / 20 // stepped, so it reads as typed characters
const SNOW_COL = 7.8
const SNOW_ROW = 11
const LIT_AREA = 580 * 500 // the terminal's size when the fire is first lit
const PHONE_ART = { width: 245, height: 235 } // the space the fire needs at its normal size
const REACH = 74 // how far the cursor parts flames and smoke

const drift = (i: number, count: number): number => {
  const edge = Math.min(i, count - 1 - i)
  return clamp(edge / 7, 0.12, 1) * (1.1 + noise(i * 0.13, 3) * 2.5 + noise(i * 0.5, 9) * 0.5)
}
const icicle = (i: number): number => Math.max(0, noise(i * 0.7, 21) - 0.56) * 9

/** The terminal's campfire, with the wind, snow and warmth around it. */
export function createCampfire(parts: CampfireParts): Campfire | null {
  const { win, mid, halo, tint, aura } = parts
  const fireContext = parts.fire.getContext('2d')
  const frontContext = parts.front.getContext('2d')
  const bloom = document.createElement('canvas')
  const bloomContext = bloom.getContext('2d')
  const yardContext = parts.yard.getContext('2d')
  if (!yardContext || !fireContext || !frontContext || !bloomContext) return null

  const fire: Layer = { el: parts.fire, g: fireContext, w: 0, h: 0, scale: 1 }
  const front: Layer = { el: parts.front, g: frontContext, w: 0, h: 0, scale: 1 }
  const floor: Layer = { el: parts.yard, g: yardContext, w: 0, h: 0, scale: 1 }
  const wind = createWind()
  const fullWindow = window.matchMedia?.(FULL_WINDOW)
  const touch = window.matchMedia?.(TOUCH)
  const fontStyle = getComputedStyle(parts.front)

  let lit = false
  let snow = false
  let wantsSnow = false
  // A fire hidden by a game picks up where it left off.
  let flame = climate.flame
  let heat = climate.heat
  let time = 0
  let lean = 0
  let leanSpeed = 0
  let flare = 0
  let flicker = 1
  let gustHit = true
  let size = 1 // how big the terminal is, and so the fire and its light
  let zoom = 1 // phones and tablets draw the fire and snow larger
  let reach = 0
  let swipeRest = 0
  let rolling = false
  const cursor = { x: -999, y: -999, vx: 0, vy: 0, at: 0 }
  let nextGust = 6
  let lastFlame = -1
  let caps: number[] = []
  let icicles: number[] = []
  let drops: Drop[] = []
  let sparks: Spark[] = []
  let puffs: Puff[] = []
  let box: Box = { left: 0, top: 0, bottom: 0, width: 0, height: 0, midLeft: 0, midTop: 0, phone: false }
  let frameId = 0
  let last = 0

  // Matcha and lavender are light palettes, even over the dark theme.
  const theme = (): 'dark' | 'light' => {
    const { classList } = document.body
    return classList.contains('dark') && !classList.contains('matcha') && !classList.contains('lavender') ? 'dark' : 'light'
  }
  const font = (weight: number, size: number): string => `${weight} ${size}px ${fontStyle.fontFamily}`

  /** Sizes a canvas to its element. `scale` enlarges what is drawn, so w and h shrink to match. */
  const fit = (layer: Layer, scale = 1): void => {
    const { clientWidth, clientHeight } = layer.el
    const w = clientWidth / scale
    const h = clientHeight / scale
    if (w === layer.w && h === layer.h && scale === layer.scale) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    layer.w = w
    layer.h = h
    layer.scale = scale
    layer.el.width = Math.round(clientWidth * ratio)
    layer.el.height = Math.round(clientHeight * ratio)
    layer.g.setTransform(ratio * scale, 0, 0, ratio * scale, 0, 0)
    lastFlame = -1
  }

  const measure = (): void => {
    const w = win.getBoundingClientRect()
    const m = mid.getBoundingClientRect()
    const phone = fullWindow?.matches ?? false
    box = { left: w.left, top: w.top, bottom: w.bottom, width: w.width, height: w.height, midLeft: m.left, midTop: m.top, phone }
    // Leaves room above the flames for the terminal's reply.
    const fits = phone ? clamp(Math.min(m.width / PHONE_ART.width, (m.height - 90) / PHONE_ART.height), 1, 2) : touch?.matches ? TABLET_ZOOM : 1
    size = phone ? 1 : clamp(Math.sqrt(w.width * w.height / LIT_AREA) / fits, 0.5, 1.8)
    if (fits !== zoom) {
      zoom = fits
      win.style.setProperty('--fire-zoom', String(zoom))
    }
    climate.x = m.left + m.width / 2
    climate.y = m.bottom - FIRE_FLOOR * zoom
    // A phone's terminal fills the window, so it has no edges to settle on.
    const count = snow && !phone ? Math.round(w.width / SNOW_COL) : 0
    if (caps.length !== count) {
      const bare = lit || heat > 0.3
      caps = Array.from({ length: count }, (_, i) => bare ? 0 : drift(i, count))
      icicles = Array.from({ length: count }, (_, i) => bare ? 0 : icicle(i))
    }
  }

  const startGust = (): void => {
    const count = Math.round(clamp(window.innerHeight / 105, 5, 9))
    // One streak always runs straight through the flames.
    wind.blow(random(0.85, 1.1), count, { x: climate.x, y: climate.y - 62 })
    gustHit = false
  }

  const drawWind = (g: CanvasRenderingContext2D): void => {
    const mode = theme()
    g.font = font(500, 13)
    wind.draw(g, 0.8, (x, y) => {
      // Air that has passed the fire carries its warmth for a while.
      const past = x - climate.x
      const warm = past > -20 && past < 260 && Math.abs(y - climate.y + 60) < 95 ? flame * (1 - past / 270) : 0
      return warm > 0.15 ? HEAT[mode][clamp(Math.round(warm * 6), 1, 6)] : INK[mode].wind
    })
  }

  const throwSparks = (count: number, push = 0): void => {
    for (let i = 0; i < count; i++) {
      sparks.push({
        x: climate.x + random(-46, 46) * zoom, y: climate.y - random(10, 80) * zoom,
        vx: random(-18, 18) + push * random(90, 300), vy: random(-150, -60) * zoom,
        life: 1, span: random(0.9, 2.6), phase: random(0, 6), snow: false,
      })
    }
  }

  const drawSnowOnTerminal = (dt: number, g: CanvasRenderingContext2D): void => {
    const { snow: snowInk, water } = INK[theme()]
    const count = caps.length
    g.font = font(500, 12)
    for (let i = 0; i < count; i++) {
      const x = box.left + (i + 0.5) * box.width / count
      const farFromFire = Math.abs(i / count - 0.5) * 1.2
      const thaw = clamp(heat * 2.4 - farFromFire)
      const settle = (pile: number[], full: number, rate: number, dripY: number): void => {
        const before = pile[i]
        if (lit) pile[i] = Math.max(0, before - thaw * rate * (0.6 + hash(i, 5) * 0.9) * dt)
        else if (heat < 0.3) pile[i] = before + (full - before) * dt * 0.25
        if (pile[i] < before && Math.random() < dt * 0.75 * thaw) drops.push({ x, y: dripY, v: random(10, 40), life: 1 })
      }
      settle(caps, drift(i, count), 0.8, box.top + 6)
      settle(icicles, icicle(i), 0.9, box.bottom + icicles[i] * SNOW_ROW)

      // A gust skims loose snow off the top.
      const blowing = windAt(x)
      if (caps[i] > 0.8 && Math.random() < blowing * dt * 1.3) {
        sparks.push({ x, y: box.top - caps[i] * SNOW_ROW, vx: random(120, 260) * blowing, vy: random(-45, 5), life: 1, span: random(0.7, 1.3), phase: 0, snow: true })
      }

      g.fillStyle = thaw > 0.25 && hash(i, Math.floor(time * 5)) < thaw * 0.35 ? water : snowInk
      for (let row = 0; row < caps[i]; row++) {
        const left = caps[i] - row
        g.globalAlpha = left < 1 ? 0.55 + left * 0.4 : 0.95
        const char = left < 0.3 ? '.' : left < 0.55 ? ':' : left < 1 ? '*' : '*%#'[Math.floor(hash(i, row) * 3)]
        g.fillText(char, x, box.top - 2 - row * (SNOW_ROW - 2))
      }
      g.globalAlpha = 0.85
      for (let row = 0; row < icicles[i]; row++) {
        const left = icicles[i] - row
        g.fillText(left < 0.5 ? "'" : left < 1 ? 'v' : '|', x, box.bottom + 10 + row * SNOW_ROW)
      }
    }

    g.fillStyle = water
    drops = drops.filter((drop) => {
      const onGlass = drop.y < box.bottom // clings, then lets go
      drop.v += (onGlass ? 45 : 620) * dt
      drop.y += drop.v * dt
      if (!onGlass) drop.x += windAt(drop.x) * 140 * dt
      if (onGlass) drop.life -= dt * 0.55
      if (drop.life <= 0 || drop.y > window.innerHeight + 10) return false
      g.globalAlpha = (onGlass ? 0.55 : 0.9) * drop.life
      g.fillText(onGlass ? (drop.v > 70 ? ';' : ',') : "'", drop.x, drop.y)
      return true
    })
    g.globalAlpha = 1
  }

  /** Pushes a spark or a puff away from the cursor and along with its motion. */
  const stir = (thing: { x: number; y: number }, dt: number): [number, number] => {
    const dx = thing.x - cursor.x
    const dy = thing.y - cursor.y
    const distance = Math.hypot(dx, dy)
    if (distance > REACH * zoom) return [0, 0]
    const near = (1 - distance / (REACH * zoom)) * dt
    const away = 190 / (distance + 8)
    return [(dx * away + cursor.vx * 1.5) * near, (dy * away + cursor.vy * 1.5) * near]
  }

  const drawParticles = (dt: number, g: CanvasRenderingContext2D): void => {
    const mode = theme()
    g.font = font(700, 12 * zoom)
    sparks = sparks.filter((spark) => {
      const sway = spark.snow ? 0 : Math.sin(time * 4 + spark.phase) * 40
      spark.life -= dt / spark.span
      if (spark.life <= 0) return false
      spark.vx += (windAt(spark.x) * 420 - spark.vx * 0.9 + sway) * dt
      spark.vy += (spark.snow ? 60 : -14) * dt
      const [pushX, pushY] = spark.snow ? [0, 0] : stir(spark, dt)
      spark.vx += pushX * 4
      spark.vy += pushY * 4
      spark.x += spark.vx * dt
      spark.y += spark.vy * dt
      g.globalAlpha = clamp(spark.life * 1.6)
      g.fillStyle = spark.snow ? INK[mode].snow : HEAT[mode][clamp(Math.round(spark.life * 7), 1, 7)]
      const char = spark.snow ? (spark.span > 1 ? '*' : '.') : spark.life > 0.7 ? '*' : spark.life > 0.35 ? '+' : '.'
      g.fillText(char, spark.x, spark.y)
      return true
    })
    g.fillStyle = INK[mode].smoke
    puffs = puffs.filter((puff) => {
      puff.life -= dt / 3
      if (puff.life <= 0) return false
      puff.x += (Math.sin(time * 1.5 + puff.phase) * 10 + windAt(puff.x) * 260) * dt
      puff.y -= 34 * dt
      const [pushX, pushY] = stir(puff, dt)
      puff.x += pushX
      puff.y += pushY
      g.globalAlpha = puff.life * 0.55
      g.fillText(puff.char, puff.x, puff.y)
      return true
    })
    g.globalAlpha = 1
  }

  const drawFire = (): void => {
    if (lastFlame >= 0 && time - lastFlame < FLAME_FRAME) return
    lastFlame = time
    const { g, w, h } = fire
    g.clearRect(0, 0, w, h)
    if (!lit && flame < 0.01) return
    const mode = theme()
    const dark = mode === 'dark'
    const heatInk = HEAT[mode]
    const ink = INK[mode]
    const centre = w / 2
    const floor = h - FIRE_FLOOR
    const glow = flame * flicker

    // Firelight on the back wall of the terminal.
    const wall = g.createRadialGradient(centre + lean * 40, floor - 40, 6, centre + lean * 30, floor - 40, Math.max(w, h) * 0.72 * Math.min(1, size))
    if (dark) {
      wall.addColorStop(0, `rgba(255,122,28,${0.42 * glow})`)
      wall.addColorStop(0.35, `rgba(214,70,12,${0.2 * glow})`)
      wall.addColorStop(1, 'rgba(120,30,0,0)')
    } else {
      wall.addColorStop(0, `rgba(255,170,60,${0.42 * glow})`)
      wall.addColorStop(0.45, `rgba(255,190,110,${0.2 * glow})`)
      wall.addColorStop(1, 'rgba(255,210,150,0)')
    }
    g.fillStyle = wall
    g.fillRect(0, 0, w, h)

    g.textAlign = 'center'
    g.font = font(600, 12)
    LOGS.forEach((line, row) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === ' ') continue
        const x = (i - line.length / 2 + 0.5) * FLAME_COL
        const ember = flame * (1 - Math.abs(x) / 130) * (0.55 + 0.45 * noise(i * 0.6, row * 3 + time * 2.2))
        if (row === STONES) g.fillStyle = ember > 0.62 ? ink.warmStone : ink.stone
        else g.fillStyle = ember > 0.66 ? heatInk[4] : ember > 0.5 ? heatInk[3] : ink.log
        g.fillText(line[i], centre + x, floor + 4 + row * 11)
      }
    })
    if (flame < 0.02) return

    // Four teardrops [centre, half-width, height], each rising and sinking on its own time.
    const tongues = [
      [0, 0.5, 1],
      [-0.36, 0.3, 0.4 + noise(time * 1.3, 60) * 0.42],
      [0.38, 0.28, 0.34 + noise(time * 1.5, 70) * 0.42],
      [0.12, 0.26, 0.7 + noise(time * 1.1, 80) * 0.5],
    ]
    const tall = Math.min(172 * size, h * 0.56) * (1 + flare * 0.3) * (1 - Math.min(0.32, Math.abs(lean) * 0.22)) * flame
    const halfWidth = FLAME_HALF_WIDTH * clamp(size, 0.7, 1.35)
    const cursorX = (cursor.x - box.midLeft) / zoom - centre
    const cursorY = floor + 4 - (cursor.y - box.midTop) / zoom
    const cols = Math.ceil(w / FLAME_COL / 2)
    const flutter = Math.floor(time * 9)
    g.font = font(700, 13)
    for (let row = 0; row * FLAME_ROW < tall * 1.45; row++) {
      const up = row * FLAME_ROW / tall
      const bend = lean * up ** 1.35 * 1.15 + (noise(up * 1.8 - time * 1.5, 40) - 0.5) * 0.5 * up
      for (let col = -cols; col <= cols; col++) {
        const x = col * FLAME_COL / halfWidth - bend
        if (Math.abs(x) > 1.05) continue
        let body = 0
        for (const [middle, width, height] of tongues) {
          const part = up / height
          if (part >= 1.12) continue
          const half = width * Math.min(1, 0.66 + part * 1.7) * (1.12 - part) ** 0.8
          body = Math.max(body, (1 - Math.abs(x - middle * (1 - part * 0.35)) / half) * (1.12 - part * 0.72))
        }
        if (body <= 0 && up > 0.9) continue
        const u = x * 3.6 + 20
        const v = up * 2.6 - time * 2.7
        const lick = noise(u, v) * 0.62 + noise(u * 2.1 + 7, v * 2.1) * 0.38 - 0.5
        // Flames part around the cursor.
        const dx = col * FLAME_COL - cursorX
        const dy = row * FLAME_ROW - cursorY
        const parted = Math.exp(-(dx * dx + dy * dy) / 760)
        const burn = clamp(body * 0.86 + lick * (0.5 + up * 0.75) - (body <= 0 ? 0.16 : 0) - parted * 0.95)
        if (burn < 0.1) continue
        g.fillStyle = heatInk[clamp(Math.floor(burn * 8.2), 0, 7)]
        g.globalAlpha = clamp(0.45 + burn)
        const char = FLAME_CHARS[clamp(1 + Math.floor(burn * 11 + hash(col, row + flutter) * 1.2), 1, FLAME_CHARS.length - 1)]
        g.fillText(char, centre + col * FLAME_COL, floor + 4 - row * FLAME_ROW)
      }
    }
    if (dark) {
      // Bloom: shrink the frame, then lay the soft copy back over it.
      bloom.width = Math.max(1, Math.floor(w / 9))
      bloom.height = Math.max(1, Math.floor(h / 9))
      bloomContext.drawImage(fire.el, 0, 0, bloom.width, bloom.height)
      g.globalCompositeOperation = 'lighter'
      g.globalAlpha = 0.5 * flicker
      g.drawImage(bloom, 0, 0, w, h)
      g.globalCompositeOperation = 'source-over'
    }
    g.globalAlpha = 1
  }

  // These layers are painted once by CSS. Frames only move and fade them.
  const warmPage = (): void => {
    const warmth = clamp(0.35 + size * 0.65, 0.5, 1) * flame * (0.35 + 0.65 * Math.min(1, heat * 2))
    const at = `translate(${climate.x + lean * 60}px, ${climate.y - 40}px)`
    halo.style.transform = at
    tint.style.transform = at
    halo.style.opacity = String(warmth * flicker)
    tint.style.opacity = String(warmth * (0.85 + flicker * 0.15))
    aura.style.opacity = String(box.phone ? 0 : warmth * flicker)
    aura.style.transform = `translate(${box.left}px, ${box.top}px)`
    // Resizing the terminal changes how far the light carries.
    const carries = Math.round(size ** 1.3 * 20) / 20
    if (carries !== reach) {
      reach = carries
      for (const el of [halo, tint, aura]) el.style.setProperty('--reach', String(reach))
    }
    const width = `${box.width}px`
    const height = `${box.height}px`
    if (aura.style.width !== width) aura.style.width = width
    if (aura.style.height !== height) aura.style.height = height
  }

  const yard = createSnowYard({
    onBuilt: parts.onSnowman,
    shed(x, y, kind) {
      const at = { x: box.midLeft + x * zoom, y: box.midTop + y * zoom }
      if (kind === 'water') drops.push({ ...at, v: random(10, 40), life: 1 })
      else sparks.push({ ...at, vx: random(-90, 90), vy: random(-90, -10), life: 1, span: random(0.6, 1.2), phase: 0, snow: true })
    },
  })

  const step = (dt: number): void => {
    time += dt
    flame = clamp(flame + (lit ? dt / 1.5 : -dt / 1.1))
    heat = clamp(heat + (lit ? dt / 7 : -dt / 3.5))
    wind.step(dt)
    if (lit && time > nextGust) {
      startGust()
      nextGust = time + random(12, 18)
    }
    if (performance.now() - cursor.at > 60) {
      cursor.vx *= Math.exp(-dt * 9)
      cursor.vy *= Math.exp(-dt * 9)
    }
    // How squarely the cursor is in the flames.
    const touch = Math.max(0, 1 - Math.abs(cursor.x - climate.x) / (130 * zoom)) * (cursor.y < climate.y + 20 && cursor.y > climate.y - 190 * size * zoom ? 1 : 0)
    swipeRest -= dt
    if (flame > 0.5 && touch > 0.2 && swipeRest < 0 && Math.hypot(cursor.vx, cursor.vy) > 480) {
      swipeRest = 0.25
      throwSparks(9, clamp(cursor.vx / 900, -1, 1))
    }

    // The flame is a spring: it lies over in the wind, swings back, then flares.
    const blowing = windAt(climate.x)
    leanSpeed += ((blowing * 1.05 + touch * clamp(cursor.vx / 700, -1.2, 1.2) - lean) * 46 - leanSpeed * 6.5) * dt
    lean += leanSpeed * dt
    if (!gustHit && blowing > 0.55) {
      gustHit = true
      if (flame > 0.5) throwSparks(26, 1)
    }
    const rebound = gustHit && blowing < 0.3 && wind.age() < 4.4 ? 1 : 0
    flare += (rebound - flare) * dt * 3.2
    flicker = clamp(0.8 + (noise(time * 5.5, 1) - 0.5) * 0.38 + (noise(time * 13, 2) - 0.5) * 0.16 + flare * 0.2 - blowing * 0.2, 0.35, 1.15)

    if (Math.random() < dt * 7 * flame) throwSparks(1)
    const smoking = lit ? flame < 0.6 : flame > 0
    if (smoking && Math.random() < dt * 22) {
      puffs.push({ x: climate.x + random(-30, 30) * zoom, y: climate.y - 12 * zoom, life: 1, phase: random(0, 6), char: pick('~()o.') })
    }
    // A little smoke always curls off the tips.
    if (lit && flame > 0.6 && Math.random() < dt * 5) {
      puffs.push({ x: climate.x + lean * 60 + random(-14, 14) * zoom, y: climate.y - 125 * size * zoom, life: 0.85, phase: random(0, 6), char: pick('~()o.') })
    }
  }

  const render = (dt: number): void => {
    climate.flame = flame
    climate.heat = heat
    measure()
    if (snow) yard.step(dt, heat, lit, mid.clientWidth / zoom, mid.clientHeight / zoom)
    fit(fire, zoom)
    fit(front)
    drawFire()
    fit(floor, zoom)
    if (!snow) floor.g.clearRect(0, 0, floor.w, floor.h)
    else yard.draw({ g: floor.g, w: floor.w, h: floor.h, dark: theme() === 'dark', family: fontStyle.fontFamily })
    front.g.clearRect(0, 0, front.w, front.h)
    front.g.textAlign = 'center'
    drawSnowOnTerminal(dt, front.g)
    drawParticles(dt, front.g)
    drawWind(front.g)
    warmPage()
  }

  const resting = (): boolean => !lit && !snow && wind.age() > 5 && flame + heat === 0 && drops.length + sparks.length + puffs.length === 0

  const frame = (now: number): void => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    step(dt)
    render(dt)
    frameId = resting() ? 0 : requestAnimationFrame(frame)
  }

  /** Reduced motion: a lit fire that holds still, with no snow, wind or sparks. */
  const renderStill = (): void => {
    flame = lit ? 1 : 0
    heat = flame
    lean = leanSpeed = flare = 0
    flicker = 0.95
    caps = []
    icicles = []
    drops = []
    sparks = []
    puffs = []
    lastFlame = -1
    render(0)
  }

  const wake = (): void => {
    snow = wantsSnow && !motionOff()
    if (motionOff()) {
      cancelAnimationFrame(frameId)
      frameId = 0
      renderStill()
    } else if (!frameId) {
      last = performance.now()
      frameId = requestAnimationFrame(frame)
    }
  }
  const refresh = (): void => { if (motionOff()) renderStill() }

  const inTerminal = (event: PointerEvent | Touch): [number, number] => {
    const m = mid.getBoundingClientRect()
    return [(event.clientX - m.left) / zoom, (event.clientY - m.top) / zoom]
  }
  const nearFire = (at: PointerEvent | Touch): boolean =>
    lit && Math.hypot(at.clientX - climate.x, at.clientY - climate.y) < 90 * zoom
  const pointerMoved = (event: PointerEvent): void => {
    if (motionOff()) return
    const now = performance.now()
    const elapsed = Math.max(8, now - cursor.at) / 1000
    // Ease into the new speed, and ignore the jump when a cursor first arrives.
    const fresh = elapsed > 0.2
    cursor.vx = fresh ? 0 : cursor.vx * 0.6 + (event.clientX - cursor.x) / elapsed * 0.4
    cursor.vy = fresh ? 0 : cursor.vy * 0.6 + (event.clientY - cursor.y) / elapsed * 0.4
    cursor.x = event.clientX
    cursor.y = event.clientY
    cursor.at = now
    if (!snow) return
    const [x, y] = inTerminal(event)
    if (rolling) yard.move(x, y)
    else if (event.target instanceof Node && mid.contains(event.target)) mid.style.cursor = yard.hover(x, y) ?? ''
  }
  const pressed = (event: PointerEvent): void => {
    if (event.button !== 0 || motionOff() || (event.target instanceof Element && event.target.closest('a, button'))) return
    const [x, y] = inTerminal(event)
    if (snow && yard.press(x, y)) {
      rolling = true
      mid.style.cursor = 'grabbing'
    } else if (nearFire(event)) {
      flare = 1.2
      throwSparks(14)
    }
  }
  const released = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') cursor.x = cursor.y = -999
    if (!rolling) return
    rolling = false
    mid.style.cursor = ''
    yard.release()
  }
  const left = (): void => { cursor.x = cursor.y = -999 }
  // Rolling snow or poking the fire on a touch screen must not scroll the terminal or raise the keyboard.
  const touched = (event: TouchEvent): void => {
    if (event.target instanceof Element && event.target.closest('a, button')) return
    const [finger] = event.touches
    if (nearFire(finger) || (snow && (rolling || yard.hover(...inTerminal(finger))))) event.preventDefault()
  }
  mid.addEventListener('pointerdown', pressed)
  mid.addEventListener('touchstart', touched, { passive: false })
  window.addEventListener('pointermove', pointerMoved, { passive: true })
  window.addEventListener('pointerup', released)
  window.addEventListener('pointercancel', released)
  document.documentElement.addEventListener('pointerleave', left)

  // Without a running loop, the still picture has to be told when to redraw.
  const resized = new ResizeObserver(refresh)
  resized.observe(mid)
  const rethemed = new MutationObserver(refresh)
  rethemed.observe(document.body, { attributes: true, attributeFilter: ['class'] })
  window.addEventListener('resize', refresh)
  const stopListening = onMotionChange(wake)
  climate.gust = wind.at

  return {
    light(on) {
      if (on && !lit) nextGust = time + 6.5
      lit = on
      wake()
    },
    stoke() {
      if (motionOff()) return
      flare = 1.6
      throwSparks(24)
    },
    setClear: yard.setClear,
    setSnow(on) {
      wantsSnow = on
      wake()
    },
    refresh,
    destroy() {
      cancelAnimationFrame(frameId)
      resized.disconnect()
      rethemed.disconnect()
      window.removeEventListener('resize', refresh)
      mid.removeEventListener('pointerdown', pressed)
      mid.removeEventListener('touchstart', touched)
      window.removeEventListener('pointermove', pointerMoved)
      window.removeEventListener('pointerup', released)
      window.removeEventListener('pointercancel', released)
      document.documentElement.removeEventListener('pointerleave', left)
      mid.style.cursor = ''
      stopListening()
      calmClimate()
    },
  }
}
