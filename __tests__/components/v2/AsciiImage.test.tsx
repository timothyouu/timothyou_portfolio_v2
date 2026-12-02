import { act, fireEvent, render } from '@testing-library/react'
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
    const bounds = frame.getBoundingClientRect()
    const entry = (isIntersecting: boolean): IntersectionObserverEntry => ({
      target: frame,
      isIntersecting,
      boundingClientRect: bounds,
      intersectionRect: bounds,
      intersectionRatio: isIntersecting ? 1 : 0,
      rootBounds: null,
      time: 0,
    })
    expect(observe).toHaveBeenCalledWith(frame)
    expect(container.querySelector('pre')).not.toBeInTheDocument()
    expect(container.querySelector('img')).not.toBeInTheDocument()

    act(() => notify([entry(false)], observer))
    expect(container.querySelector('pre')).not.toBeInTheDocument()

    act(() => notify([entry(true)], observer))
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


it('loads the portrait fallback only after a photo fails and keeps the other photo available', async () => {
  const loadAscii = jest.fn(async (): Promise<string> => 'portrait art')
  const { container, findByText } = render(
    <AsciiImage loadAscii={loadAscii} asciiOnPhotoError caption="portrait" defaultUrl="/portrait-default.jpg" revealUrl="/portrait-real.jpg" />,
  )
  const defaultPhoto = container.querySelector('.default-img')
  const revealPhoto = container.querySelector('.reveal')
  if (!defaultPhoto || !revealPhoto) throw new Error('Both portrait photos should initially be available')
  expect(loadAscii).not.toHaveBeenCalled()
  expect(container.querySelector('pre')).not.toBeInTheDocument()

  fireEvent.error(defaultPhoto)

  expect(await findByText('portrait art')).toBeInTheDocument()
  expect(container.querySelector('.ascii-frame')).toHaveClass('default-photo-failed')
  expect(defaultPhoto).not.toBeInTheDocument()
  expect(revealPhoto).toBeInTheDocument()

  fireEvent.error(revealPhoto)

  expect(container.querySelector('.ascii-frame')).toHaveClass('reveal-photo-failed')
  expect(revealPhoto).not.toBeInTheDocument()
  expect(loadAscii).toHaveBeenCalledTimes(1)
})
