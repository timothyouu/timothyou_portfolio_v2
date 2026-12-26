'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { createCampfire, type Campfire as Engine } from '@/lib/v2/campfire'

type Props = {
  win: RefObject<HTMLDivElement | null>
  mid: RefObject<HTMLDivElement | null>
  lit: boolean
  snow: boolean
  /** No command output in the way, so there is room for a snowman. */
  clear: boolean
  /** Goes up each time another log is thrown on. */
  logs: number
  onSnowman: () => void
}

/** ASCII campfire behind the terminal's text. Its warmth reaches the whole page. */
export default function Campfire({ win, mid, lit, snow, clear, logs, onSnowman }: Props) {
  const built = useRef(onSnowman)
  const yard = useRef<HTMLCanvasElement>(null)
  const fire = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const halo = useRef<HTMLDivElement>(null)
  const tint = useRef<HTMLDivElement>(null)
  const aura = useRef<HTMLDivElement>(null)
  const engine = useRef<Engine | null>(null)

  useEffect(() => { built.current = onSnowman })
  useEffect(() => {
    if (!win.current || !mid.current || !fire.current || !yard.current || !front.current || !halo.current || !tint.current || !aura.current) return
    engine.current = createCampfire({
      win: win.current, mid: mid.current, fire: fire.current, yard: yard.current, front: front.current,
      halo: halo.current, tint: tint.current, aura: aura.current,
      onSnowman: () => built.current(),
    })
    return () => { engine.current?.destroy(); engine.current = null }
  }, [win, mid])

  useEffect(() => engine.current?.setSnow(snow), [snow])
  useEffect(() => engine.current?.setClear(clear), [clear])
  useEffect(() => engine.current?.light(lit), [lit])
  useEffect(() => { if (logs) engine.current?.stoke() }, [logs])
  // The terminal re-renders as it is dragged, and a still fire has to follow it.
  useEffect(() => engine.current?.refresh())

  return (
    <>
      <canvas ref={fire} className="campfire" aria-hidden="true" />
      <canvas ref={yard} className="campfire" aria-hidden="true" />
      {/* Outside the terminal, which clips its contents and can be transformed. */}
      {createPortal(
        <div aria-hidden="true">
          <div ref={halo} className="campfire-halo" />
          <div ref={tint} className="campfire-tint" />
          <div ref={aura} className="campfire-aura" />
          <canvas ref={front} className="campfire-front" />
        </div>,
        document.body,
      )}
    </>
  )
}
