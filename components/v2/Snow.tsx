'use client'

import { useEffect, useRef } from 'react'
import { climate, windAt } from '@/lib/v2/climate'
import { motionOff, onMotionChange } from '@/lib/v2/motion'
import { createWind } from '@/lib/v2/wind'

type Flake = { x: number; y: number; depth: number; phase: number; melt: number }

const AREA_PER_FLAKE = 20_000
const MAX_FLAKES = 80
const MIN_FLAKES = 28 // so a phone still gets a proper snowfall

/** Quiet typed snow that falls behind the page. */
export default function Snow() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const style = getComputedStyle(canvas)
    let flakes: Flake[] = []
    let width = 0
    let height = 0
    let frameId = 0
    let last = 0
    const breeze = createWind()
    let untilBreeze = 4
    climate.breeze = breeze.at

    const resize = (): void => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      // Keep the flakes already falling where they are, relative to the window.
      for (const flake of flakes) {
        flake.x *= w / (width || w)
        flake.y *= h / (height || h)
      }
      width = w
      height = h
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const count = Math.max(MIN_FLAKES, Math.min(MAX_FLAKES, Math.round((w * h) / AREA_PER_FLAKE)))
      flakes = Array.from({ length: count }, (_, i) => flakes[i] ?? {
        x: Math.random() * w,
        y: Math.random() * h,
        depth: Math.random(),
        phase: Math.random() * Math.PI * 2,
        melt: 0,
      })
    }

    const frame = (now: number): void => {
      frameId = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      ctx.clearRect(0, 0, width, height)
      // The campfire's warmth spreads out from the terminal until it covers the window.
      const warmth = climate.heat * Math.hypot(width, height) * 1.05
      ctx.textAlign = 'center'
      // A light breeze now and then. The fire brings its own, stronger wind.
      breeze.step(dt)
      untilBreeze -= dt
      if (untilBreeze < 0 && climate.flame === 0) {
        breeze.blow(0.3 + Math.random() * 0.15, 3)
        untilBreeze = 11 + Math.random() * 8
      }
      ctx.font = `500 13px ${style.fontFamily}`
      breeze.draw(ctx, 0.4, () => style.color)
      for (const flake of flakes) {
        const { depth } = flake
        const wind = windAt(flake.x)
        const thawing = Math.hypot(flake.x - climate.x, flake.y - climate.y) < warmth
        flake.melt = Math.max(0, Math.min(1, flake.melt + (thawing ? 1.1 : -2) * dt))
        const melted = flake.melt > 0.3
        flake.y += ((16 + depth * 30) * (1 + flake.melt * 5) - wind * 12) * dt
        flake.x += ((Math.sin(now / 1900 + flake.phase) * 9 + 3) * (0.4 + depth) * (1 - flake.melt) + wind * (170 + depth * 190)) * dt
        if (flake.y > height + 20) { flake.y = -20; flake.x = Math.random() * width; flake.melt = climate.heat > 0.85 ? 1 : 0 }
        if (flake.x > width + 20) flake.x = -20
        if (flake.melt === 1) continue
        ctx.globalAlpha = (0.15 + depth * 0.32) * Math.min(1, (1 - flake.melt) * 2)
        ctx.fillStyle = melted ? '#6ea3ec' : style.color // follows the theme
        ctx.font = `${Math.round(9 + depth * 11)}px ${style.fontFamily}`
        ctx.fillText(melted ? "'" : depth < 0.35 ? '·' : '*', flake.x, flake.y)
      }
    }

    const start = (): void => {
      cancelAnimationFrame(frameId)
      ctx.clearRect(0, 0, width, height)
      if (motionOff()) return
      last = performance.now()
      frameId = requestAnimationFrame(frame)
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    start()
    const stopListening = onMotionChange(start)
    return () => {
      cancelAnimationFrame(frameId)
      observer.disconnect()
      climate.breeze = () => 0
      stopListening()
    }
  }, [])

  return <canvas ref={ref} className="snow" aria-hidden="true" />
}
