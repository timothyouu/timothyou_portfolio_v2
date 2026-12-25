import { render, screen, fireEvent, act } from '@testing-library/react'
import Terminal, { type TerminalApi } from '@/components/v2/Terminal'
import { climate, fireRequest } from '@/lib/v2/climate'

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
