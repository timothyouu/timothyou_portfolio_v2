import { LINKS } from '@/data/v2/config'

// Supply both URLs only after verifying live membership and neighbouring sites.
export function MountTam({ neighbours }: { neighbours?: { previous: string; next: string } }) {
  function arrow(label: string, symbol: string, href?: string) {
    return href
      ? <a href={href} aria-label={label}>{symbol}</a>
      : <button type="button" disabled aria-label={label}>{symbol}</button>
  }

  return (
    <nav className="webring" aria-label="Mount Tam webring">
      {arrow('Previous site in Mount Tam webring', '←', neighbours?.previous)}
      <a href="https://mount-tam.com/">Mount Tam</a>
      {arrow('Next site in Mount Tam webring', '→', neighbours?.next)}
    </nav>
  )
}

// Single source of truth for the v2 footer — rendered on both Home and About
// so the webring, copyright, and socials stay identical app-wide.
export default function Footer() {
  return (
    <footer className="foot">
      <div className="foot-info">
        <MountTam />
        <span>© 2026 Timothy Ou · built with matcha & love</span>
      </div>
      <div className="socials">
        <a href={LINKS.github} target="_blank" rel="noopener">github</a>
        <a href={LINKS.linkedin} target="_blank" rel="noopener">linkedin</a>
        <a href={LINKS.x} target="_blank" rel="noopener">x</a>
        <a href={LINKS.email}>email</a>
      </div>
    </footer>
  )
}
