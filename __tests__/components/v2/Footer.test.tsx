import { render, screen, within } from '@testing-library/react'
import Footer from '@/components/v2/Footer'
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

  it('reserves one Mount Tam host and keeps the credit outside it', () => {
    const { container } = render(<Footer />)
    const hosts = container.querySelectorAll('[data-webring="mount-tam"][data-member="timothy-ou"]')
    expect(hosts).toHaveLength(1)
    expect(hosts[0]).not.toHaveTextContent(/©|←|→/)
    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.getByText(/built with matcha & love/)).toBeInTheDocument()
  })

  it('keeps all three links usable without the widget script', () => {
    render(<Footer />)
    const links = within(screen.getByRole('navigation', { name: 'Mount Tam webring' })).getAllByRole('link')
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      'https://mount-tam.com/prev/timothy-ou',
      'https://mount-tam.com/',
      'https://mount-tam.com/next/timothy-ou',
    ])
    expect(links[0]).toHaveAccessibleName('Previous site in Mount Tam webring')
    expect(links[1]).toHaveAccessibleName('Mount Tam')
    expect(links[2]).toHaveAccessibleName('Next site in Mount Tam webring')
  })

  it('renders inside a footer element', () => {
    const { container } = render(<Footer />)
    expect(container.querySelector('footer')).toBeInTheDocument()
  })
})
