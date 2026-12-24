import { render, screen, within } from '@testing-library/react'
import About from '@/components/v2/About'

jest.mock('@/components/v2/BrailleImage', () => () => null)
jest.mock('@/components/v2/TopBar', () => () => null)
jest.mock('@/components/v2/Footer', () => () => null)

test('programs and linked awards follow community in display order', () => {
  const { container } = render(<About goTo={jest.fn()} setSettingsOpen={jest.fn()} />)
  const programs = container.querySelector<HTMLElement>('#community + #programs')!
  const awards = container.querySelector<HTMLElement>('#programs + #awards')!
  expect(container.querySelector('#awards + #ram')).toBeInTheDocument()
  expect(within(programs).getAllByRole('listitem').map(item => item.textContent)).toEqual([
    'Break Through Tech AI',
    'LPL Financial Sophomore Summit',
    'Capital One Tech Summit',
    'American Express Discovery Program',
  ])
  const links = within(awards).getAllByRole('link')
  expect(links).toHaveLength(2)
  expect(links[0]).toHaveAccessibleName('Cal Hacks 13.0 Best Use of SpacetimeDB')
  expect(links[0]).toHaveAttribute('href', 'https://spacetimedb.com/blog/cal-hacks-13-winners#joint-fourth-place-in-no-particular-order')
  expect(links[1]).toHaveAccessibleName('CSU AI Summer Camp 2nd place overall')
  expect(links[1]).toHaveAttribute('href', 'https://dxhub.calpoly.edu/ai-summer-camp-archive/2026-csu-ai-summer-camp-projects/')
  for (const link of links) {
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }
  const card = screen.getByText("FullyHacks, CSUF's annual hackathon").closest('.card') as HTMLElement
  expect(within(card).getByText('Director')).toBeInTheDocument()
  expect(within(card).getByText('Managing teams, finding sponsors, and making the hackathon happen.')).toBeInTheDocument()
})
