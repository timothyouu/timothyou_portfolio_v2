import Script from 'next/script'
import { LINKS } from '@/data/v2/config'

// Single source of truth for the v2 footer — rendered on both Home and About
// so the webring, copyright, and socials stay identical app-wide.
export default function Footer() {
  return (
    <footer className="foot">
      <div className="foot-info">
        <div data-webring="mount-tam" data-member="timothy-ou">
          {/* The widget's shadow root hides these links once it loads. */}
          <nav className="ring-fallback" aria-label="Mount Tam webring">
            <a href="https://mount-tam.com/prev/timothy-ou" aria-label="Previous site in Mount Tam webring">‹</a>
            <a href="https://mount-tam.com/">Mount Tam</a>
            <a href="https://mount-tam.com/next/timothy-ou" aria-label="Next site in Mount Tam webring">›</a>
          </nav>
        </div>
        <Script src="https://mount-tam.com/embed.js" strategy="afterInteractive" />
        <span>© 2026 Timothy Ou<span className="foot-made"><span> · </span>built with matcha & love</span></span>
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
