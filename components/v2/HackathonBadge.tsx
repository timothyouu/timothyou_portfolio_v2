'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import Image from 'next/image'
import { BADGE_PROJECTS, BADGE_ROLE } from '@/data/v2/badge'
import { createBadgeMotion, type BadgeMotion } from '@/lib/v2/badge-motion'

export default function HackathonBadge({ onOpenProject }: { onOpenProject: (title: string) => void }) {
  const [flipped, setFlipped] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const turn = useRef<HTMLDivElement>(null)
  const strap = useRef<SVGPathElement>(null)
  const frontFlip = useRef<HTMLButtonElement>(null)
  const backFlip = useRef<HTMLButtonElement>(null)
  const motion = useRef<BadgeMotion | null>(null)
  const moveFocus = useRef(false)

  useEffect(() => {
    if (!stage.current || !card.current || !turn.current || !strap.current) return
    const created = createBadgeMotion({ stage: stage.current, card: card.current, turn: turn.current, strap: strap.current })
    motion.current = created
    return () => {
      created.destroy()
      motion.current = null
    }
  }, [])

  useEffect(() => {
    motion.current?.setFlipped(flipped)
    // The side that was focused just became inert, so carry keyboard focus across.
    if (moveFocus.current) (flipped ? backFlip : frontFlip).current?.focus({ preventScroll: true })
    moveFocus.current = false
  }, [flipped])

  const flip = (event: MouseEvent) => {
    // Just missing a project should not turn the list away.
    if (flipped && event.target instanceof Element && !event.target.closest('.badge-flip, .badge-top')) return
    moveFocus.current = event.detail === 0
    setFlipped((side) => !side)
  }

  return (
    <div className="badge" ref={stage}>
      <svg className="badge-strap" aria-hidden="true">
        <path id="badge-strap-path" ref={strap} />
        <text dy="3.5"><textPath href="#badge-strap-path" startOffset="6">timothy_ou ~/ projects ~/ timothy_ou ~/ projects ~/</textPath></text>
      </svg>
      <div
        className="badge-card"
        ref={card}
        onClickCapture={(event) => { if (motion.current?.wasDragged()) event.stopPropagation() }}
        onClick={flip}
      >
        <div className="badge-clip" aria-hidden="true" />
        <div className="badge-turn" ref={turn}>
          <div className="badge-face" inert={flipped}>
            <div className="badge-top"><span>hacker</span><span>2026</span></div>
            <Image src="/uploads/badge-portrait.webp" alt="Portrait of Timothy" width={704} height={536} sizes="176px" loading="eager" draggable={false} />
            <div className="badge-name">Timothy Ou</div>
            <div className="badge-role">{BADGE_ROLE}</div>
            <button type="button" className="badge-flip" ref={frontFlip} aria-label="Flip badge to see projects">flip ↻</button>
          </div>
          <div className="badge-face badge-back" inert={!flipped}>
            <div className="badge-top"><span>projects</span><span>{String(BADGE_PROJECTS.length).padStart(2, '0')}</span></div>
            {BADGE_PROJECTS.map(({ title, event, winner }) => (
              <button
                key={title}
                type="button"
                className="badge-row"
                onClick={(click) => { click.stopPropagation(); onOpenProject(title) }}
              >
                <span>{event}</span>
                {winner && <em>winner</em>}
                <strong>{title}</strong>
              </button>
            ))}
            <button type="button" className="badge-flip" ref={backFlip} aria-label="Flip badge to the front">flip ↻</button>
          </div>
        </div>
      </div>
    </div>
  )
}
