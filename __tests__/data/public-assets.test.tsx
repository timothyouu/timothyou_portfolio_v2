import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render } from '@testing-library/react'
import About from '@/components/v2/About'
import { photos } from '@/data/photos'
import { projects } from '@/data/projects'
import { LINKS } from '@/data/v2/config'
import { HOME_PROJECTS } from '@/data/v2/projects'

jest.mock('@/components/v2/useNearViewport', () => ({ useNearViewport: () => true }))
jest.mock('@/lib/v2/top-tracks', () => ({ fetchStoredTopTracks: async () => null }))

const publicDir = join(__dirname, '../../public')
const maxPublicBytes = 100_000_000

function directoryBytes(directory: string): number {
  return readdirSync(directory, { withFileTypes: true }).reduce((total, entry) => {
    const path = join(directory, entry.name)
    return total + (entry.isDirectory() ? directoryBytes(path) : statSync(path).size)
  }, 0)
}

function expectPublicAssets(paths: string[]): void {
  const missing = [...new Set(paths)].filter((path) => {
    const stats = statSync(join(publicDir, path.slice(1)), { throwIfNoEntry: false })
    return !path.startsWith('/') || !stats?.isFile() || stats.size === 0
  })
  expect(missing).toEqual([])
}

function imagePath(src: string): string {
  const url = new URL(src, 'https://portfolio.test')
  return url.searchParams.get('url') ?? decodeURIComponent(url.pathname)
}

it('keeps deployed public assets within 100 MB', () => {
  expect(directoryBytes(publicDir)).toBeLessThanOrEqual(maxPublicBytes)
})

it('ships the v1 galleries, v2 project previews, and resume assets', () => {
  expectPublicAssets([
    ...photos.map(({ path }) => path),
    ...projects.map(({ path }) => path),
    ...HOME_PROJECTS.flatMap(({ image, previews = [] }) => [
      ...(image ? [image] : []),
      ...previews.map(({ src }) => src),
    ]),
    LINKS.resume,
  ])
})

it('ships every About photo, responsive ASCII variant, and Braille fallback', () => {
  const { container } = render(<About goTo={jest.fn()} setSettingsOpen={jest.fn()} realistic />)
  const frames = container.querySelectorAll('.braille-frame')
  const photos = Array.from(container.querySelectorAll<HTMLImageElement>('.braille-photo'))
  const artwork = Array.from(container.querySelectorAll<HTMLImageElement>('.ascii-original'))

  expect(frames.length).toBeGreaterThan(0)
  expect(photos).toHaveLength(frames.length)
  expect(artwork).toHaveLength(frames.length)

  const variants = artwork.flatMap(({ srcset }) => srcset.split(',').map((entry) => entry.trim().split(/\s+/)[0]))
  expectPublicAssets([
    ...photos.map(({ src }) => imagePath(src)),
    ...artwork.map(({ src }) => imagePath(src)),
    ...variants.map(imagePath),
  ])

  artwork.forEach((image) => fireEvent.error(image))
  const fallbacks = Array.from(container.querySelectorAll<HTMLImageElement>('.braille-art'))
  expect(fallbacks).toHaveLength(frames.length)
  expectPublicAssets(fallbacks.map(({ src }) => imagePath(src)))
})
