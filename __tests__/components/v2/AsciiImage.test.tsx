import { act, render } from '@testing-library/react'
import AsciiImage from '@/components/v2/AsciiImage'

it('keeps deferred captions in place and loads art and photos as the tile approaches the viewport', () => {
  const originalObserver = global.IntersectionObserver
  const observe = jest.fn()
  const unobserve = jest.fn()
  const observer = { observe, unobserve } as unknown as IntersectionObserver
  const createObserver = jest.fn((_callback: IntersectionObserverCallback, _options?: IntersectionObserverInit) => observer)
  global.IntersectionObserver = createObserver

  try {
    const { container, getByText, unmount } = render(
      <AsciiImage ascii="tile art" caption="gallery tile" defaultUrl="/uploads/before, image.jpg" revealUrl="/after.jpg" imageSizes="200px" defer />,
    )
    const frame = getByText('gallery tile').parentElement
    if (!frame) throw new Error('The gallery tile should have a frame')
    const [notify] = createObserver.mock.calls[0]
    expect(observe).toHaveBeenCalledWith(frame)
    expect(container.querySelector('pre')).not.toBeInTheDocument()
    expect(container.querySelector('img')).not.toBeInTheDocument()

    act(() => notify([{ target: frame, isIntersecting: false } as IntersectionObserverEntry], observer))
    expect(container.querySelector('pre')).not.toBeInTheDocument()

    act(() => notify([{ target: frame, isIntersecting: true } as IntersectionObserverEntry], observer))
    expect(container.querySelector('pre')).toHaveTextContent('tile art')
    expect(container.querySelector('.default-img')).toHaveAttribute('src', expect.stringContaining('%2Fuploads%2Fbefore%252C%2520image.jpg'))
    expect(container.querySelector('.reveal')).toHaveAttribute('src', expect.stringContaining('%2Fafter.jpg'))
    expect(unobserve).toHaveBeenCalledWith(frame)
    unmount()
  } finally {
    global.IntersectionObserver = originalObserver
  }
})

it('displays the portrait photos without waiting for ASCII and retains the matcha swap', async () => {
  let finish = (_art: string) => {}
  const loadAscii = () => new Promise<string>((resolve) => { finish = resolve })
  const { container } = render(
    <AsciiImage loadAscii={loadAscii} caption="portrait" defaultUrl="/portrait-default.jpg" revealUrl="/portrait-real.jpg" imageSizes="340px" />,
  )
  expect(container.querySelector('.default-img')).toBeInTheDocument()
  expect(container.querySelector('.reveal')).toBeInTheDocument()
  expect(container.querySelector('pre')).not.toBeInTheDocument()

  await act(async () => finish('portrait art'))
  expect(container.querySelector('pre')).toHaveTextContent('portrait art')

  act(() => window.dispatchEvent(new CustomEvent('portfolio:easter', { detail: { theme: 'matcha' } })))
  expect(container.querySelector('pre')).toHaveTextContent('steam rising softly here')
  act(() => window.dispatchEvent(new CustomEvent('portfolio:easter', { detail: { theme: 'none' } })))
  expect(container.querySelector('pre')).toHaveTextContent('portrait art')
})
