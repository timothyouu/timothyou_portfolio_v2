import { fireEvent, render, screen } from '@testing-library/react'
import type { ImageProps } from 'next/image'
import BrailleImage from '@/components/v2/BrailleImage'

jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt, className, onError, onLoad, src }: ImageProps) => (
    <img alt={alt} className={className} onError={onError} onLoad={onLoad} src={typeof src === 'string' ? src : undefined} />
  ),
}))

const props = {
  artwork: 'portrait',
  caption: 'me',
  photo: '/uploads/portrait.jpg',
  sizes: '340px',
  eager: true,
  photoBased: true,
}

it('defers the original until toggled and retains the artwork while the photo loads', () => {
  const { container } = render(<BrailleImage {...props} realistic={false} />)
  const button = screen.getByRole('button', { name: 'Toggle portrait photo' })
  const illustration = container.querySelector('.ascii-original')
  expect(illustration).toHaveAttribute('src', '/ascii-art/v4/portrait-384.webp')
  expect(illustration).toHaveAttribute('srcset', expect.stringContaining('portrait-1024.webp 1024w'))
  expect(container.querySelector('.braille-art')).not.toBeInTheDocument()
  expect(container.querySelector('.braille-photo')).not.toBeInTheDocument()

  fireEvent.click(button)
  const photo = container.querySelector('.braille-photo')
  if (!photo) throw new Error('Expected the original photo to be requested')
  expect(button).toHaveAttribute('aria-pressed', 'false')
  fireEvent.load(photo)
  expect(button).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(button)
  expect(button).toHaveAttribute('aria-pressed', 'false')
})

it('keeps the illustration visible if the photo cannot be decoded in realistic mode', () => {
  const { container } = render(<BrailleImage {...props} realistic />)
  const button = screen.getByRole('button', { name: 'Toggle portrait photo' })
  const photo = container.querySelector('.braille-photo')
  if (!photo) throw new Error('Expected the original photo in realistic mode')
  fireEvent.error(photo)
  expect(container.querySelector('.ascii-original')).toBeInTheDocument()
  expect(container.querySelector('.braille-art')).not.toBeInTheDocument()
  expect(button).toHaveAttribute('data-photo-visible', 'false')
})

it('loads Braille only when the illustration fails and keeps the photo deferred', () => {
  const { container } = render(<BrailleImage {...props} realistic={false} />)
  const illustration = container.querySelector('.ascii-original')
  if (!illustration) throw new Error('Expected the original illustration')
  fireEvent.error(illustration)
  expect(container.querySelector('.ascii-original')).not.toBeInTheDocument()
  expect(container.querySelector('.braille-art')).toHaveAttribute('src', '/braille/v1/portrait.webp')
  expect(container.querySelector('.braille-photo')).not.toBeInTheDocument()
})
