import { render, screen, within } from '@testing-library/react'
import Footer, { MountTam } from '@/components/v2/Footer'
import { LINKS } from '@/data/v2/config'

describe('v2/Footer', () => {
  it('renders the copyright notice', () => {
    render(<Footer />)
    expect(screen.getByText(/© 2026 Timothy Ou/)).toBeInTheDocument()
  })

  it('renders social links', () => {
    render(<Footer />)
    expect(screen.getByText('github')).toBeInTheDocument()
    expect(screen.getByText('linkedin')).toBeInTheDocument()
    expect(screen.getByText('x')).toBeInTheDocument()
    expect(screen.getByText('email')).toBeInTheDocument()
  })

  it('social links point to the correct URLs', () => {
    render(<Footer />)
    expect(screen.getByText('github').closest('a')).toHaveAttribute('href', LINKS.github)
    expect(screen.getByText('linkedin').closest('a')).toHaveAttribute('href', LINKS.linkedin)
    expect(screen.getByText('email').closest('a')).toHaveAttribute('href', LINKS.email)
  })

  it('links only to the directory while membership is pending', () => {
    render(<Footer />)
    const nav = within(screen.getByRole('navigation', { name: 'Mount Tam webring' }))
    expect(nav.getByRole('button', { name: 'Previous site in Mount Tam webring' })).toBeDisabled()
    expect(nav.getByRole('button', { name: 'Next site in Mount Tam webring' })).toBeDisabled()
    expect(nav.getAllByRole('link')).toHaveLength(1)
    expect(nav.getByRole('link', { name: 'Mount Tam' })).toHaveAttribute('href', 'https://mount-tam.com/')
  })

  it('uses supplied neighbour links in reading order', () => {
    render(<MountTam neighbours={{ previous: 'https://previous.example/', next: 'https://next.example/' }} />)
    const links = screen.getAllByRole('link')
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      'https://previous.example/',
      'https://mount-tam.com/',
      'https://next.example/',
    ])
    expect(links[0]).toHaveAccessibleName('Previous site in Mount Tam webring')
    expect(links[2]).toHaveAccessibleName('Next site in Mount Tam webring')
  })

  it('renders inside a footer element', () => {
    const { container } = render(<Footer />)
    expect(container.querySelector('footer')).toBeInTheDocument()
  })
})
