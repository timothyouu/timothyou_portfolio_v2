import { LINKS } from '@/data/v2/config'

// Single source of truth for the v2 footer — rendered on both Home and About
// so the webring, copyright, and socials stay identical app-wide.
export default function Footer() {
  return (
    <footer className="foot">
      <div className="webring">
        <a href="https://mount-tam.com/prev/timothy-ou" aria-label="Previous site in Mount Tam webring">←</a>
        <span>© 2026 Timothy Ou</span>
        <a href="https://mount-tam.com/next/timothy-ou" aria-label="Next site in Mount Tam webring">→</a>
        <span className="foot-made"><span>· </span>built with matcha & love</span>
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
