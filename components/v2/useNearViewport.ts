'use client'

import { useEffect, useState, type RefObject } from 'react'

const nearbyFrames = new Map<Element, () => void>()
let viewportObserver: IntersectionObserver | undefined

function observeNearby(frame: HTMLElement, show: () => void) {
  if (typeof IntersectionObserver === 'undefined') {
    show()
    return
  }

  const observer = viewportObserver ??= new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      nearbyFrames.get(entry.target)?.()
      nearbyFrames.delete(entry.target)
      observer.unobserve(entry.target)
    }
  }, { rootMargin: '300px' })
  nearbyFrames.set(frame, show)
  observer.observe(frame)

  return () => {
    nearbyFrames.delete(frame)
    observer.unobserve(frame)
  }
}

export function useNearViewport(ref: RefObject<HTMLElement | null>, defer: boolean) {
  const [approached, setApproached] = useState(false)
  const active = !defer || approached

  useEffect(() => {
    if (!active && ref.current) return observeNearby(ref.current, () => setApproached(true))
  }, [active, ref])

  return active
}
