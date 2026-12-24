import { fireEvent, render, screen } from '@testing-library/react'
import HackathonBadge from '@/components/v2/HackathonBadge'
import Home from '@/components/v2/Home'
import { BADGE_PROJECTS } from '@/data/v2/badge'
import { HOME_PROJECTS } from '@/data/v2/projects'

jest.mock('@/components/v2/TopBar', () => () => null)
jest.mock('@/components/v2/Footer', () => () => null)

beforeAll(() => { window.scrollTo = jest.fn() })

test('every badge project exists in the project list', () => {
  const titles = HOME_PROJECTS.map((project) => project.title)
  BADGE_PROJECTS.forEach(({ title }) => expect(titles).toContain(title))
})

test('Figillion is fifth, right before WalkBack', () => {
  expect(HOME_PROJECTS.slice(4, 6).map((project) => project.title)).toEqual(['Figillion', 'WalkBack'])
})

test('flipping swaps which side is reachable', () => {
  render(<HackathonBadge onOpenProject={jest.fn()} />)
  const front = screen.getByText('hacker').closest('.badge-face')
  const back = screen.getByText('projects').closest('.badge-face')
  expect(front).not.toHaveAttribute('inert')
  expect(back).toHaveAttribute('inert')
  fireEvent.click(screen.getByLabelText('Flip badge to see projects'))
  expect(front).toHaveAttribute('inert')
  expect(back).not.toHaveAttribute('inert')
  expect(screen.getByLabelText('Flip badge to the front')).toHaveFocus()
})

test('choosing a project reports it without flipping the badge', () => {
  const onOpenProject = jest.fn()
  render(<HackathonBadge onOpenProject={onOpenProject} />)
  fireEvent.click(screen.getByLabelText('Flip badge to see projects'))
  fireEvent.click(screen.getByText('Figillion'))
  expect(onOpenProject).toHaveBeenCalledWith('Figillion')
  expect(screen.getByText('hacker').closest('.badge-face')).toHaveAttribute('inert')
})

test('a click that just misses a project keeps the list showing', () => {
  render(<HackathonBadge onOpenProject={jest.fn()} />)
  fireEvent.click(screen.getByLabelText('Flip badge to see projects'))
  const back = screen.getByText('projects').closest('.badge-face')
  if (!back?.parentElement) throw new Error('The badge has no back')
  fireEvent.click(back)
  fireEvent.click(back.parentElement)
  expect(back).not.toHaveAttribute('inert')
  fireEvent.click(screen.getByLabelText('Flip badge to the front'))
  expect(back).toHaveAttribute('inert')
})

test('a badge project opens in the list, even from the second page', () => {
  render(<Home goTo={jest.fn()} setSettingsOpen={jest.fn()} />)
  fireEvent.click(screen.getByLabelText('next projects'))
  expect(screen.getByText('WalkBack')).toBeInTheDocument()
  const row = screen.getByText('LA Hacks 2026').closest('button')
  if (!row) throw new Error('Tenet is missing from the badge')
  fireEvent.click(row)
  expect(screen.getByText(/^Built at LA Hacks 2026 on an NVIDIA DGX Spark/)).toBeInTheDocument()
  expect(screen.queryByText('WalkBack')).not.toBeInTheDocument()
})
