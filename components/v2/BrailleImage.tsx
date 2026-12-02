'use client'

import Image from 'next/image'
import { useRef, useState } from 'react'
import { useNearViewport } from './useNearViewport'

type Props = {
  artwork: string
  caption: string
  photo: string
  photoPosition?: string
  sizes: string
  wide?: boolean
  eager?: boolean
  realistic: boolean
}

export default function BrailleImage({
  artwork, caption, photo, photoPosition, sizes, wide = false, eager = false, realistic,
}: Props) {
  const frame = useRef<HTMLButtonElement>(null)
  const active = useNearViewport(frame, !eager)
  const [hovered, setHovered] = useState(false)
  const [selection, setSelection] = useState<{ realistic: boolean; photo: boolean }>()
  const [requested, setRequested] = useState(false)
  const [artFailed, setArtFailed] = useState(false)
  const [photoReady, setPhotoReady] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)

  const wantsPhoto = selection?.realistic === realistic ? selection.photo : realistic !== hovered
  const showingPhoto = photoReady && !photoFailed && (wantsPhoto || artFailed)
  const loadPhoto = realistic || requested || artFailed
  const accessibleName = caption === 'me' ? 'Toggle portrait photo' : 'Toggle photo for ' + caption

  return (
    <button
      ref={frame}
      type="button"
      className={wide ? 'ascii-frame braille-frame wide' : 'ascii-frame braille-frame'}
      aria-label={accessibleName}
      aria-pressed={showingPhoto}
      data-photo-visible={showingPhoto}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'mouse' || !window.matchMedia('(any-hover: hover)').matches) return
        setHovered(true)
        setRequested(true)
      }}
      onPointerLeave={() => setHovered(false)}
      onClick={() => {
        setRequested(true)
        setSelection({ realistic, photo: !wantsPhoto })
      }}
    >
      {active && !artFailed && (
        <Image
          alt=""
          className="braille-art"
          src={'/braille/v1/' + artwork + '.webp'}
          fill
          unoptimized
          loading="eager"
          fetchPriority={eager ? 'high' : undefined}
          draggable={false}
          onError={() => setArtFailed(true)}
        />
      )}
      {active && loadPhoto && !photoFailed && (
        <Image
          alt=""
          className="braille-photo"
          src={photo}
          fill
          loading="eager"
          sizes={sizes}
          style={photoPosition ? { objectPosition: photoPosition } : undefined}
          draggable={false}
          onLoad={() => setPhotoReady(true)}
          onError={() => setPhotoFailed(true)}
        />
      )}
      {artFailed && photoFailed && <span className="braille-unavailable">Image unavailable</span>}
      <span className="caption">{caption}</span>
    </button>
  )
}
