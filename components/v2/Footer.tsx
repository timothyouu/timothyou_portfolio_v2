import { LINKS } from '@/data/v2/config'

// Enable only after the owner merges members/timothy-ou.json and the
// deployed ring lists this site with healthy neighbours. Revert if removed.
const mountTamActive = false
const ring = 'https://mount-tam.com/'

export function MountTam({ active }: { active: boolean }) {
  return (
    <nav className="webring" aria-label="Mount Tam webring">
      {active && <a href={`${ring}prev/timothy-ou`} aria-label="Previous site in Mount Tam webring">←</a>}
      <a href={ring}>Mount Tam</a>
      {active && <a href={`${ring}next/timothy-ou`} aria-label="Next site in Mount Tam webring">→</a>}
    </nav>
  )
}

// Single source of truth for the v2 footer — rendered on both Home and About
// so the webring, copyright, and socials stay identical app-wide.
export default function Footer() {
  return (
    <footer className="foot">
      <span>© 2026 Timothy Ou · built with matcha & love</span>
      <MountTam active={mountTamActive} />
      <div className="socials">
        <a href={LINKS.github} target="_blank" rel="noopener">github</a>
        <a href={LINKS.linkedin} target="_blank" rel="noopener">linkedin</a>
        <a href={LINKS.x} target="_blank" rel="noopener">x</a>
        <a href={LINKS.email}>email</a>
      </div>
    </footer>
  )
}
