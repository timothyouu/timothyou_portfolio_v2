'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { ASCII_DATA } from '@/data/v2/ascii-data'

type Props = {
  ascii?: string
  loadAscii?: () => Promise<string>
  asciiOnPhotoError?: boolean
  caption?: string
  label?: string
  height?: number | string
  width?: number | string
  className?: string
  revealUrl?: string
  revealPosition?: string
  defaultUrl?: string
  imageSizes?: string
  defer?: boolean
}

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

function getEasterTheme() {
  if (typeof window === 'undefined') return 'none'
  return (window as Window & { PORTFOLIO_EASTER?: string }).PORTFOLIO_EASTER || 'none'
}

function imageSource(url: string) {
  // The local optimizer must receive escaped spaces and commas in uploaded file paths.
  return url.replace(/[, ]/g, encodeURIComponent)
}

function buildPlaceholder(text?: string) {
  const safe = (text || 'placeholder').toUpperCase()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice"><defs><pattern id="s" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#e8e8e6"/><line x1="0" y1="0" x2="0" y2="14" stroke="#c8c8c6" stroke-width="6"/></pattern></defs><rect width="400" height="400" fill="url(#s)"/><rect x="20" y="20" width="360" height="360" fill="none" stroke="#0a0a0a" stroke-width="1" stroke-dasharray="4 4"/><text x="200" y="200" text-anchor="middle" dominant-baseline="middle" font-family="JetBrains Mono, monospace" font-size="20" font-weight="600" fill="#0a0a0a">${safe}</text><text x="200" y="226" text-anchor="middle" dominant-baseline="middle" font-family="JetBrains Mono, monospace" font-size="11" fill="#5a5a5a">[ drop-in image ]</text></svg>`
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`
}

export default function AsciiImage({
  ascii, loadAscii, caption, label, height, width, className = '', revealUrl, revealPosition, defaultUrl,
  imageSizes, defer = false, asciiOnPhotoError = false,
}: Props) {
  const [easterTheme, setEasterTheme] = useState(getEasterTheme)
  const [approached, setApproached] = useState(false)
  const [loadedAscii, setLoadedAscii] = useState<string>()
  const [failedDefaultUrl, setFailedDefaultUrl] = useState<string>()
  const [failedRevealUrl, setFailedRevealUrl] = useState<string>()
  const frameRef = useRef<HTMLDivElement>(null)
  const preRef = useRef<HTMLPreElement>(null)
  const active = !defer || approached
  const defaultPhotoFailed = asciiOnPhotoError && defaultUrl !== undefined && failedDefaultUrl === defaultUrl
  const revealPhotoFailed = asciiOnPhotoError && revealUrl !== undefined && failedRevealUrl === revealUrl
  const photoFailed = defaultPhotoFailed || revealPhotoFailed
  const showAscii = !asciiOnPhotoError || photoFailed
  const art = easterTheme === 'matcha' ? ASCII_DATA.matcha_cup : ascii ?? loadedAscii
  const displayAscii = showAscii ? art : undefined

  useEffect(() => {
    const frame = frameRef.current
    if (active || !frame) return
    return observeNearby(frame, () => setApproached(true))
  }, [active])

  useEffect(() => {
    if (!active || !showAscii || !loadAscii) return
    let cancelled = false
    void loadAscii().then((art) => {
      if (!cancelled) setLoadedAscii(art)
    }).catch(() => {
      // The photos still display if the ASCII chunk fails to load.
    })
    return () => { cancelled = true }
  }, [active, loadAscii, showAscii])

  useEffect(() => {
    if (!active) return
    setEasterTheme(getEasterTheme())
    const handler = (e: Event) => setEasterTheme((e as CustomEvent<{ theme: string }>).detail.theme)
    window.addEventListener('portfolio:easter', handler)
    return () => window.removeEventListener('portfolio:easter', handler)
  }, [active])

  useEffect(() => {
    const frame = frameRef.current
    const pre = preRef.current
    if (!frame || !pre) return

    const fit = () => {
      const frameWidth = frame.clientWidth
      const frameHeight = frame.clientHeight
      const textWidth = pre.scrollWidth
      const textHeight = pre.scrollHeight
      if (!frameWidth || !frameHeight || !textWidth || !textHeight) return

      const wide = frame.classList.contains('wide')
      const scale = wide ? frameHeight / textHeight : Math.min(frameWidth / textWidth, frameHeight / textHeight)
      const left = wide || photoFailed ? `${(frameWidth - textWidth * scale) / 2}px` : '0px'
      const transform = `scale(${scale})`
      if (pre.style.left !== left) pre.style.left = left
      if (photoFailed) {
        const top = `${(frameHeight - textHeight * scale) / 2}px`
        if (pre.style.top !== top) pre.style.top = top
      }
      if (pre.style.transform !== transform) pre.style.transform = transform
    }

    if (typeof ResizeObserver === 'undefined') {
      fit()
      window.addEventListener('resize', fit)
      return () => window.removeEventListener('resize', fit)
    }

    const observer = new ResizeObserver(fit)
    observer.observe(frame)
    observer.observe(pre)
    return () => observer.disconnect()
  }, [active, className, displayAscii, photoFailed])

  const position = revealPosition || 'center 50%'
  const imageStyle = { objectFit: 'cover', objectPosition: position } as const
  const frameClassName = [
    'ascii-frame',
    className,
    defaultUrl && 'has-default',
    defaultPhotoFailed && 'default-photo-failed',
    revealPhotoFailed && 'reveal-photo-failed',
  ].filter(Boolean).join(' ')

  return (
    <div className={frameClassName} style={{ height, width }} ref={frameRef}>
      {active && (
        <>
          {displayAscii && <pre ref={preRef}>{displayAscii}</pre>}
          {defaultUrl && !defaultPhotoFailed && (
            <Image
              className="default-img"
              alt=""
              fill
              loading="eager"
              sizes={imageSizes}
              src={imageSource(defaultUrl)}
              style={imageStyle}
              draggable={false}
              onError={asciiOnPhotoError ? () => setFailedDefaultUrl(defaultUrl) : undefined}
            />
          )}
          {revealUrl && !revealPhotoFailed && (
            <Image
              className="reveal"
              alt=""
              fill
              loading="eager"
              sizes={imageSizes}
              src={imageSource(revealUrl)}
              style={imageStyle}
              draggable={false}
              onError={asciiOnPhotoError ? () => setFailedRevealUrl(revealUrl) : undefined}
            />
          )}
          {!revealUrl && <div className="reveal" style={{ backgroundImage: buildPlaceholder(label || caption), backgroundPosition: position }} />}
        </>
      )}
      {caption && <div className="caption">{caption}</div>}
    </div>
  )
}
