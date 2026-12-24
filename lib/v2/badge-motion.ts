// The strap is a chain of points and the card is a heavy last link, so swinging,
// dragging and throwing all come out of the same small simulation.
const LINKS = 8
const STRAP = 150
const CARD_W = 204
const CARD_H = 286
const STEP = 1 / 120
const DRAG_THRESHOLD = 8
const TOUCH_DRAG_THRESHOLD = 14

type Point = { x: number; y: number; px: number; py: number; weight: number }
type Drag = { x: number; y: number; along: number; side: number; startX: number; startY: number; moved: boolean }

export type BadgeElements = {
  stage: HTMLElement
  card: HTMLElement
  turn: HTMLElement
  strap: SVGPathElement
}

export type BadgeMotion = {
  setFlipped: (flipped: boolean) => void
  /** True from the moment a drag starts until just after its trailing click. */
  wasDragged: () => boolean
  destroy: () => void
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

function hangingPoints(): Point[] {
  return Array.from({ length: LINKS + 2 }, (_, i) => {
    const y = i <= LINKS ? (STRAP * i) / LINKS : STRAP + CARD_H
    return { x: 0, y, px: 0, py: y, weight: i === 0 ? 0 : i === LINKS + 1 ? 0.22 : 1 }
  })
}

export function createBadgeMotion({ stage, card, turn, strap }: BadgeElements): BadgeMotion {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const cleanup = new AbortController()
  const { signal } = cleanup
  let points = hangingPoints()
  let still = reduced?.matches ?? false
  let visible = true
  let frameId = 0
  let last = 0
  let time = 0
  let spare = 0
  let scale = 1
  let centerX = 0
  let flipped = false
  let angle = 0
  let spin = 0
  let tilt = 0
  let tiltGoal = 0
  let drag: Drag | null = null
  let dragged = false

  const clip = (): Point => points[LINKS]
  const foot = (): Point => points[LINKS + 1]

  function layout(): void {
    centerX = stage.clientWidth / 2
    scale = clamp(stage.clientWidth / 300, 0.7, 1)
  }

  function pullTowardPointer(held: Drag): void {
    const a = clip()
    const b = foot()
    const ux = (b.x - a.x) / CARD_H
    const uy = (b.y - a.y) / CARD_H
    const gripX = a.x + ux * held.along - uy * held.side
    const gripY = a.y + uy * held.along + ux * held.side
    const reach = (STRAP + held.along) * 1.05
    const distance = Math.hypot(held.x, held.y)
    const limit = distance > reach ? reach / distance : 1
    const dx = (held.x * limit - gripX) * 0.3
    const dy = (held.y * limit - gripY) * 0.3
    a.x += dx; a.y += dy; b.x += dx; b.y += dy
  }

  function keepLengths(): void {
    for (let i = 0; i <= LINKS; i++) {
      const a = points[i]
      const b = points[i + 1]
      const length = i === LINKS ? CARD_H : STRAP / LINKS
      const dx = b.x - a.x
      const dy = b.y - a.y
      const distance = Math.hypot(dx, dy) || 1
      const correction = (distance - length) / distance / (a.weight + b.weight)
      a.x += dx * correction * a.weight; a.y += dy * correction * a.weight
      b.x -= dx * correction * b.weight; b.y -= dy * correction * b.weight
    }
  }

  function step(): void {
    // The project side comes to rest so its rows are easy to hit.
    const calm = flipped && !drag
    const breeze = drag || calm ? 0 : 150 * Math.sin(time * 0.8) + 70 * Math.sin(time * 1.9 + 1)
    const keep = calm ? 0.955 : 0.9965
    for (const point of points) {
      if (!point.weight) continue
      const vx = (point.x - point.px) * keep
      const vy = (point.y - point.py) * keep
      point.px = point.x; point.py = point.y
      point.x += vx + (point === foot() ? breeze : 0) * STEP * STEP
      point.y += vy + 2600 * STEP * STEP
    }
    if (drag) pullTowardPointer(drag)
    for (let pass = 0; pass < 14; pass++) keepLengths()
    spin += (((flipped ? 180 : 0) - angle) * 90 - spin * 11) * STEP
    angle += spin * STEP
    tilt += (tiltGoal - tilt) * STEP * 9
  }

  function draw(): void {
    const line = points.slice(0, LINKS + 1).map((p) => [centerX + p.x * scale, p.y * scale])
    let path = `M${line[0]}`
    for (let i = 1; i < line.length - 1; i++) {
      path += `Q${line[i]} ${(line[i][0] + line[i + 1][0]) / 2},${(line[i][1] + line[i + 1][1]) / 2}`
    }
    strap.setAttribute('d', `${path}L${line[LINKS]}`)
    const a = clip()
    const b = foot()
    const lean = Math.atan2(a.x - b.x, b.y - a.y)
    card.style.transform = `translate(${centerX + a.x * scale - CARD_W / 2}px,${a.y * scale}px) rotate(${lean}rad) scale(${scale})`
    turn.style.transform = `rotateY(${angle + tilt + clamp((b.x - b.px) * 5, -16, 16)}deg)`
  }

  function frame(now: number): void {
    frameId = 0
    spare = Math.min(0.05, spare + (now - last) / 1000)
    last = now
    // Hold still under a press, so it lands on the row it started on.
    if (drag && !drag.moved) spare = 0
    while (spare >= STEP) { time += STEP; step(); spare -= STEP }
    draw()
    run()
  }

  function run(): void {
    if (!frameId && visible && !still && !document.hidden) frameId = requestAnimationFrame(frame)
  }

  function wake(): void {
    last = performance.now()
    spare = 0
    run()
  }

  function settle(): void {
    points = hangingPoints()
    angle = flipped ? 180 : 0
    spin = 0; tilt = 0; tiltGoal = 0; drag = null
    draw()
  }

  function pointerPosition(event: PointerEvent): { x: number; y: number } {
    const box = stage.getBoundingClientRect()
    return { x: (event.clientX - box.left - centerX) / scale, y: (event.clientY - box.top) / scale }
  }

  card.addEventListener('pointerdown', (event) => {
    if (event.button || still) return
    const at = pointerPosition(event)
    const a = clip()
    const b = foot()
    const ux = (b.x - a.x) / CARD_H
    const uy = (b.y - a.y) / CARD_H
    const rx = at.x - a.x
    const ry = at.y - a.y
    drag = { ...at, along: rx * ux + ry * uy, side: ry * ux - rx * uy, startX: event.clientX, startY: event.clientY, moved: false }
  }, { signal })

  card.addEventListener('pointermove', (event) => {
    if (drag) {
      Object.assign(drag, pointerPosition(event))
      const threshold = event.pointerType === 'touch' ? TOUCH_DRAG_THRESHOLD : DRAG_THRESHOLD
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > threshold) {
        // Capturing only once it is a drag leaves plain clicks on the buttons alone.
        drag.moved = dragged = true
        card.setPointerCapture?.(event.pointerId)
        card.classList.add('held')
      }
    } else if (event.pointerType === 'mouse' && !still && !flipped) {
      const box = card.getBoundingClientRect()
      tiltGoal = ((event.clientX - box.left) / box.width - 0.5) * 22
    }
  }, { signal })
  card.addEventListener('pointerleave', () => { tiltGoal = 0 }, { signal })

  const release = (): void => {
    if (!drag) return
    drag = null
    card.classList.remove('held')
    setTimeout(() => { dragged = false }) // after the click that follows a drag
  }
  window.addEventListener('pointerup', release, { signal })
  window.addEventListener('pointercancel', release, { signal })
  document.addEventListener('visibilitychange', wake, { signal })
  reduced?.addEventListener?.('change', () => {
    still = reduced.matches
    if (still) settle()
    wake()
  }, { signal })

  const inView = typeof IntersectionObserver === 'undefined' ? null
    : new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake() })
  inView?.observe(stage)
  const resized = typeof ResizeObserver === 'undefined' ? null
    : new ResizeObserver(() => { layout(); draw() })
  resized?.observe(stage)

  layout()
  if (!still) { foot().px -= 2.2; clip().px -= 1.2 } // starts mid-swing
  draw()
  wake()

  return {
    setFlipped(next) {
      flipped = next
      tiltGoal = 0
      if (still) { angle = next ? 180 : 0; draw() }
    },
    wasDragged: () => dragged,
    destroy() {
      cleanup.abort()
      cancelAnimationFrame(frameId)
      visible = false
      inView?.disconnect()
      resized?.disconnect()
    },
  }
}
