import { render, screen, fireEvent, act } from '@testing-library/react'
import Terminal, { type TerminalApi } from '@/components/v2/Terminal'
import { asksForSnowman, climate, finishWeather, fireRequest, fixWeatherTypo } from '@/lib/v2/climate'
import * as engine from '@/lib/v2/campfire'
import { createSnowYard } from '@/lib/v2/snowman'
import { createWind } from '@/lib/v2/wind'

// A plain copy, so a test can replace the engine.
jest.mock('@/lib/v2/campfire', () => ({ __esModule: true, ...jest.requireActual('@/lib/v2/campfire') }))

const api: TerminalApi = {
  goTo: jest.fn(), navigate: jest.fn(), setTheme: jest.fn(), setVersion: jest.fn(),
  setTweak: jest.fn(), openProject: jest.fn(), scrollTo: jest.fn(), close: jest.fn(),
  getState: () => ({ page: 'home', theme: 'dark', version: 'v2', font: 'JetBrains Mono', asciiSize: 7, hoverReveal: 'ascii' }),
}

async function run(line: string): Promise<void> {
  const input = screen.getByRole('textbox')
  await act(async () => {
    fireEvent.change(input, { target: { value: line } })
    fireEvent.keyDown(input, { key: 'Enter' })
  })
}

beforeEach(() => {
  // jsdom has no canvas. A null context leaves the drawing out of these tests.
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => { jest.restoreAllMocks() })

test.each(["it's chilly", "I'm COLD", 'brrrr', 'kinda freezing in here', 'campfire'])('"%s" asks for a fire', (line) => {
  expect(fireRequest(line)).toBe('light')
})

test.each(['put it out', 'put the fire out', 'ok too hot'])('"%s" asks for it to be put out', (line) => {
  expect(fireRequest(line)).toBe('out')
})

test.each(['help', 'open scold', 'coldplay', 'contact', 'output'])('"%s" is not about the fire', (line) => {
  expect(fireRequest(line)).toBeNull()
})

test('the terminal lights, feeds and puts out the fire', async () => {
  render(<Terminal open onClose={jest.fn()} api={api} />)
  const win = screen.getByRole('dialog')
  expect(document.querySelector('.campfire')).toBeNull()

  await run('put it out')
  expect(screen.getByText('nothing is burning.')).toBeInTheDocument()

  await run("it's chilly")
  expect(win).toHaveClass('lit')
  expect(win.querySelector('.campfire')).toBeInTheDocument()
  expect(screen.getByText('come sit by the fire.')).toBeInTheDocument()

  await run('still cold')
  expect(screen.getByText('tossed another log on.')).toBeInTheDocument()
  expect(screen.getByText(/say "put it out"/)).toBeInTheDocument()

  await run('put it out')
  expect(win).not.toHaveClass('lit')
  expect(screen.getByText('fire out. bundle up.')).toBeInTheDocument()
})

test('closing the terminal puts the fire out and lets the page cool', async () => {
  const { rerender } = render(<Terminal open onClose={jest.fn()} api={api} />)
  await run('brr')
  climate.heat = 1
  climate.flame = 1
  rerender(<Terminal open={false} onClose={jest.fn()} api={api} />)
  expect(climate).toMatchObject({ heat: 0, flame: 0 })
  expect(document.querySelector('.campfire-halo')).toBeNull()
  rerender(<Terminal open onClose={jest.fn()} api={api} />)
  expect(screen.getByRole('dialog')).not.toHaveClass('lit')
})

test('a real command wins over a cold word in its arguments', async () => {
  render(<Terminal open onClose={jest.fn()} api={api} />)
  await run('open cold')
  expect(screen.getByRole('dialog')).not.toHaveClass('lit')
  expect(screen.getByText(/no project "cold"/)).toBeInTheDocument()
})

test('holiday snow settles on the terminal before any fire is lit', async () => {
  await act(async () => { render(<Terminal open onClose={jest.fn()} api={api} snow />) })
  expect(document.querySelector('.campfire-front')).toBeInTheDocument()
  expect(screen.getByRole('dialog')).not.toHaveClass('lit')
})

test('asking for a snowman explains how, or says there is no snow', async () => {
  expect(asksForSnowman('do you wanna build a snowman')).toBe(true)
  const { rerender } = render(<Terminal open onClose={jest.fn()} api={api} />)
  await run('snowman')
  expect(screen.getByText('no snow to roll right now.')).toBeInTheDocument()
  await act(async () => { rerender(<Terminal open onClose={jest.fn()} api={api} snow />) })
  await run('build a snowman')
  expect(screen.getByText(/stack three/)).toBeInTheDocument()
})

test('three rolled balls make a snowman, and the fire melts it', () => {
  const onBuilt = jest.fn()
  const shed = jest.fn()
  const yard = createSnowYard({ onBuilt, shed })
  const [w, h] = [580, 280]
  yard.step(0.016, 0, false, w, h)
  expect(yard.hover(100, h - 100)).toBeNull()
  expect(yard.press(100, 40)).toBe(false)

  const roll = (from: number, to: number): void => {
    expect(yard.press(from, h - 10)).toBe(true)
    for (let i = 1; i <= 40; i++) yard.move(from + (to - from) * i / 40, h - 10)
  }
  roll(30, 200)
  yard.release()
  roll(560, 380)
  yard.move(200, 60)
  yard.release()
  expect(onBuilt).not.toHaveBeenCalled()
  roll(360, 260)
  yard.move(200, 30)
  yard.release()
  expect(onBuilt).toHaveBeenCalledTimes(1)
  expect(yard.hover(200, h - 30)).toBe('pointer')

  shed.mockClear()
  for (let i = 0; i < 60 * 12; i++) yard.step(1 / 60, 1, true, w, h)
  expect(shed).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'water')
  expect(yard.hover(200, h - 30)).toBeNull()
  expect(yard.press(200, h - 10)).toBe(false)
})

test('a snowball in the middle shuffles clear of the campfire', () => {
  const yard = createSnowYard({ onBuilt: jest.fn(), shed: jest.fn() })
  const [w, h] = [580, 280]
  for (let i = 0; i < 60 * 40; i++) yard.step(1 / 60, 0, false, w, h) // snow settles again
  expect(yard.press(180, h - 10)).toBe(true)
  for (let x = 180; x <= 300; x += 3) yard.move(x, h - 10)
  yard.release()
  for (let i = 0; i < 60; i++) yard.step(1 / 60, 0.05, true, w, h)
  yard.step(1 / 60, 0, false, w, h)
  expect(yard.hover(w / 2, h - 45)).toBeNull()
  expect(yard.hover(w / 2 + 95, h - 30)).toBe('grab')
})

test('fire commands put the keyboard away on touch screens only', async () => {
  const media = window.matchMedia
  render(<Terminal open onClose={jest.fn()} api={api} />)
  const input = screen.getByRole('textbox')
  await run("it's chilly")
  expect(input).toHaveFocus()
  window.matchMedia = jest.fn().mockReturnValue({ matches: true, addEventListener: jest.fn(), removeEventListener: jest.fn() })
  await run('whoami')
  expect(input).toHaveFocus()
  await run('put it out')
  expect(input).not.toHaveFocus()
  window.matchMedia = media
})

test('fire commands wipe what came before them', async () => {
  render(<Terminal open onClose={jest.fn()} api={api} />)
  await run('whoami')
  await run("it's chilly")
  expect(screen.queryByText(/junior cs/)).toBeNull()
  expect(screen.getByText("it's chilly")).toBeInTheDocument()
  await run('still cold')
  expect(screen.queryByText('come sit by the fire.')).toBeNull()
  await run('whoami')
  await run('put it out')
  expect(screen.queryByText(/junior cs/)).toBeNull()
  expect(document.querySelectorAll('.term-line.cmd')).toHaveLength(1)
})

test('a snowman can only be built in a clear terminal', async () => {
  const setClear = jest.fn()
  jest.spyOn(engine, 'createCampfire').mockReturnValue({ light: jest.fn(), stoke: jest.fn(), setSnow: jest.fn(), refresh: jest.fn(), destroy: jest.fn(), setClear })
  await act(async () => { render(<Terminal open onClose={jest.fn()} api={api} snow />) })
  expect(setClear).toHaveBeenLastCalledWith(true)
  for (const line of ['clear', "it's chilly", 'put it out', 'snowman']) {
    await run('whoami')
    expect(setClear).toHaveBeenLastCalledWith(false)
    await run(line)
    expect(setClear).toHaveBeenLastCalledWith(true)
    expect(screen.queryByText(/junior cs/)).toBeNull()
  }
})

test('snow cannot be rolled while the terminal has text in it', () => {
  const yard = createSnowYard({ onBuilt: jest.fn(), shed: jest.fn() })
  // The melted yard above is shared, so let fresh snow settle first.
  for (let i = 0; i < 60 * 30; i++) yard.step(1 / 60, 0, false, 580, 280)
  expect(yard.hover(60, 270)).toBe('grab')
  yard.setClear(false)
  expect(yard.hover(60, 270)).toBeNull()
  expect(yard.press(60, 270)).toBe(false)
  yard.setClear(true)
  expect(yard.press(60, 270)).toBe(true)
})

test('wind rises and dies away, and a weaker gust blows less', () => {
  const peak = (power: number): number => {
    const wind = createWind()
    expect(wind.at(0)).toBe(0)
    wind.blow(power, 3)
    let most = 0
    for (let i = 0; i < 400; i++) { wind.step(1 / 60); most = Math.max(most, wind.at(0)) }
    expect(wind.at(0)).toBe(0)
    expect(wind.age()).toBe(Infinity)
    return most
  }
  expect(peak(0.35)).toBeGreaterThan(0)
  expect(peak(0.35)).toBeLessThan(peak(1) / 2)
})

test.each([
  ["it's chily", "it's chilly"], ['its chlily', 'its chilly'], ['campfrie', 'campfire'], ['frezing', 'freezing'],
  ['so codl', 'so cold'], ['snowmna', 'snowman'], ['build a snoman', 'build a snowman'], ['put it otu', 'put it out'],
])('"%s" is corrected to "%s"', (typed, fixed) => {
  expect(fixWeatherTypo(typed)).toBe(fixed)
})

test.each(["it's chilly", 'code', 'gold', 'confirm', 'snow', 'put it on', 'hello', 'projects', ''])('"%s" is left alone', (line) => {
  expect(fixWeatherTypo(line)).toBe(line)
})

test.each([['it', "'s chilly"], ['its c', 'hilly'], ['It’s ch', 'illy'], ['put i', 't out'], ['sn', 'owman']])('"%s" is finished with "%s"', (typed, suffix) => {
  expect(finishWeather(typed)?.suffix).toBe(suffix)
})

test('Tab finishes a weather line, and a typo still lights the fire', async () => {
  render(<Terminal open onClose={jest.fn()} api={api} />)
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: 'its ch' } })
  fireEvent.keyDown(input, { key: 'Tab' })
  expect(input).toHaveValue("it's chilly")
  await run("it's chily")
  expect(screen.getByRole('dialog')).toHaveClass('lit')
  expect(screen.getByText("it's chilly")).toBeInTheDocument()
  await run('open snowmna')
  expect(screen.getByText(/no project "snowmna"/)).toBeInTheDocument()
})
