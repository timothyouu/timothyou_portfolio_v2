import { scrollToElement } from '@/lib/utils'
import { glideTo, motionOff, onMotionChange, setMotion } from '@/lib/v2/motion'

const scrollTo = jest.fn()

beforeEach(() => {
  scrollTo.mockClear()
  window.scrollTo = scrollTo
  // A device that asks for reduced motion.
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addEventListener: jest.fn() })
})
afterEach(() => setMotion(true))

test('motion stays on when the device asks for less of it', () => {
  expect(motionOff()).toBe(false)
  glideTo(500)
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' }) // the first step of a glide
})

test('the site switch stops motion and tells whoever is listening', () => {
  const listener = jest.fn()
  const stop = onMotionChange(listener)
  setMotion(false)
  setMotion(false)
  expect(listener).toHaveBeenCalledTimes(1)
  expect(motionOff()).toBe(true)
  expect(document.body).toHaveClass('no-motion')

  document.body.innerHTML = '<div id="spot"></div>'
  scrollToElement('spot', -40)
  expect(scrollTo).toHaveBeenCalledTimes(1)
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 40, behavior: 'instant' })

  stop()
  setMotion(true)
  expect(listener).toHaveBeenCalledTimes(1)
  expect(document.body).not.toHaveClass('no-motion')
})
