'use client'

import { useEffect, useState } from 'react'
import type { Track } from '@/data/v2/config'
import topTracksData from '@/data/v2/top-tracks.json'
import { fetchStoredTopTracks } from '@/lib/v2/top-tracks'
import BrailleImage from './BrailleImage'
import TopBar from './TopBar'
import Footer from './Footer'
import { titleCase } from '@/lib/utils'

const FALLBACK_TOP_TRACKS = topTracksData as Track[]

const PORTRAIT_SIZES = '(max-width: 384px) calc(100vw - 44px), 340px'
const LORE_SIZES = '(max-width: 760px) calc(50vw - 28px), (max-width: 1000px) calc((100vw - 104px) / 3), (max-width: 1100px) calc(20vw - 26px), 194px'

function TopTracks() {
  const [topTracks, setTopTracks] = useState<Track[]>(FALLBACK_TOP_TRACKS)

  useEffect(() => {
    const dataUrl = process.env.NEXT_PUBLIC_MUSIC_DATA_URL
    if (!dataUrl) return

    let cancelled = false
    void fetchStoredTopTracks(dataUrl).then((tracks) => {
      if (!cancelled && tracks) setTopTracks(tracks)
    })
    return () => { cancelled = true }
  }, [])

  return (
    <ul>
      {topTracks.map((track, index) => (
        <li key={index}>
          <span className="t">{titleCase(track.name)}</span>
          <span className="s">{titleCase(track.artist)}</span>
        </li>
      ))}
    </ul>
  )
}

type LorePhoto = {
  artwork: string
  caption: string
  photo: string
  photoPosition?: string
  photoBased?: boolean
}

const lorePhotos: LorePhoto[] = [
  { artwork: "seattle-skyline", caption: "seattle skyline", photo: "/uploads/space_needle2-ebececc4.jpg", photoPosition: "center 15%" },
  { artwork: "taco-trip", caption: "taco trip", photo: "/uploads/IMG_9129-2314c628.jpg", photoBased: true },
  { artwork: "teamlab-balls", caption: "teamlabs balls", photo: "/uploads/balls-e2e8a6fe.jpg" },
  { artwork: "heytea-run", caption: "heytea run", photo: "/uploads/IMG_9035-2ce0c16b.jpg", photoBased: true },
  { artwork: "la-hacks", caption: "lahacks", photo: "/uploads/IMG_8830-8458d277.JPG", photoBased: true },
  { artwork: "heytea-selfie", caption: "heytea selfie", photo: "/uploads/heytea_gang-b66fcda1.jpg", photoBased: true },
  { artwork: "diamondhacks", caption: "diamondhacks", photo: "/uploads/diamondhacks-ea5635d3.jpg", photoBased: true },
  { artwork: "photomatica", caption: "photomatica", photo: "/uploads/photomatic-c91e334f.jpg", photoBased: true },
  { artwork: "uw-cherry-blossoms", caption: "uw cherry blossoms", photo: "/uploads/uw_cherry_blossom2-39d93bd4.jpg" },
  { artwork: "field-of-light", caption: "field of light", photo: "/uploads/light_field-8d968858.jpg" },
  { artwork: "figma-boba", caption: "figma boba", photo: "/uploads/figma_boba-d79270c6.jpg", photoBased: true },
  { artwork: "devfest-la", caption: "devfest la", photo: "/uploads/google_devfest-850e6b52.jpg", photoBased: true },
  { artwork: "lone-cypress", caption: "lone cypress", photo: "/uploads/lone_cypress-2054df0d.JPEG" },
  { artwork: "snoqualmie-falls", caption: "snoqualmie falls", photo: "/uploads/snoqualmie_falls-24f9860d.jpg" },
  { artwork: "calhacks-sf", caption: "calhacks :: sf", photo: "/uploads/calhacks_group-bc254ff6.jpg", photoBased: true },
  { artwork: "color-me-mine", caption: "color me mine", photo: "/uploads/color_me_mine-cb36f579.jpg", photoBased: true },
  { artwork: "palace-of-fine-arts-photo", caption: "palace of fine arts", photo: "/uploads/palace2-3032b520.jpg", photoBased: true },
  { artwork: "on-the-bus", caption: "on the bus", photo: "/uploads/colorado_friends-86b3b37d.jpg", photoBased: true },
  { artwork: "openai-workshop", caption: "openai workshop", photo: "/uploads/workshop_openai-f9208a43.jpg", photoBased: true },
  { artwork: "figma-config-lore", caption: "figma config", photo: "/uploads/figma-config-lore.webp", photoBased: true },
]

type AboutProps = {
  goTo: (page: string) => void
  setSettingsOpen: (toggle: (open: boolean) => boolean) => void
  realistic?: boolean
}

export default function About({ goTo, setSettingsOpen, realistic = false }: AboutProps) {
  return (
    <div className="shell">
      <TopBar current="about" goTo={goTo} setSettingsOpen={setSettingsOpen} />

      {/* HI */}
      <section id="about-top" className="about-section about-hi">
        <div className="bio">
          <h1>hi, i'm timmy.</h1>
          <p>
            I like building things end-to-end that solve real problems and leave an impact.
            My interests span full-stack engineering, AI/ML, and product thinking.
          </p>
          <p className="muted">
            Right now, I’m deep in multi-agent orchestration and AI tooling, hitting hackathons,
            and side-questing on whatever catches my attention that week.
          </p>
          <p className="muted">
            Outside of coding, I enjoy meeting new people, exploring new places, and sharing my CS journey on LinkedIn to help others along the way.
          </p>
        </div>
        <div className="portrait">
          <BrailleImage
            artwork="portrait"
            photoBased
            caption="me"
            photo="/uploads/timothy_ou_pfp_sqr.jpg"
            sizes={PORTRAIT_SIZES}
            realistic={realistic}
            eager
          />
        </div>
      </section>

      {/* EXPERIENCE */}
      <section id="experience" className="about-section">
        <h3>experience</h3>
        <div className="timeline">
          <div className="exp">
            <div className="when">Sep 2026 to Present</div>
            <div className="what">
              <div className="role">Product Lab Member</div>
              <div className="org">OpenAI</div>
              <div className="blurb">Testing unreleased OpenAI products and providing feedback directly to product teams</div>
            </div>
          </div>
          <div className="exp">
            <div className="when">Mar 2026 to Aug 2026</div>
            <div className="what">
              <div className="role">ChatGPT Student Lab Member</div>
              <div className="org">OpenAI</div>
              <div className="blurb">One of 50 students nationwide contributing product feedback and AI research</div>
            </div>
          </div>
          <div className="exp">
            <div className="when">Jan 2026 to Present</div>
            <div className="what">
              <div className="role">Embedded Tutor</div>
              <div className="org">California State University, Fullerton</div>
              <div className="blurb">Helping intro CS and C++ students debug and figure things out in real time</div>
            </div>
          </div>
          <div className="exp">
            <div className="when">Aug 2025 to Present</div>
            <div className="what">
              <div className="role">Campus Leader</div>
              <div className="org">Figma</div>
              <div className="blurb">Growing the design and tech community on campus through events
</div>
            </div>
          </div>
          <div className="exp">
            <div className="when">Jun 2025 to Aug 2025</div>
            <div className="what">
              <div className="role">Technical Research Assistant</div>
              <div className="org">California Institute of Technology</div>
              <div className="blurb">Volunteer tech support and data work at the research lab</div>
            </div>
          </div>
        </div>
      </section>

      {/* COMMUNITY */}
      <section id="community" className="about-section">
        <h3>community</h3>
        <div className="community">
          <div className="card">
            <div className="role">Open Source Officer &middot; Marketing Officer</div>
            <div className="org">ACM, CSUF Chapter</div>
            <div className="blurb">Open source workshops and marketing that got people to show up</div>
          </div>
          <div className="card">
            <div className="role">Director</div>
            <div className="org">FullyHacks, CSUF&apos;s annual hackathon</div>
            <div className="blurb">Managing teams, finding sponsors, and making the hackathon happen.</div>
          </div>
        </div>
      </section>

      <section id="programs" className="about-section">
        <h3>programs</h3>
        <ul className="about-list">
          <li>Break Through Tech AI</li>
          <li>LPL Financial Sophomore Summit</li>
          <li>Capital One Tech Summit</li>
          <li>American Express Discovery Program</li>
        </ul>
      </section>

      <section id="awards" className="about-section">
        <h3>awards</h3>
        <ul className="about-list">
          <li>
            <a href="https://spacetimedb.com/blog/cal-hacks-13-winners#joint-fourth-place-in-no-particular-order"
              target="_blank" rel="noopener noreferrer">
              <span>Cal Hacks 13.0 <span className="award-detail">Best Use of SpacetimeDB</span></span>
              <span aria-hidden="true">↗</span>
            </a>
          </li>
          <li>
            <a href="https://dxhub.calpoly.edu/ai-summer-camp-archive/2026-csu-ai-summer-camp-projects/"
              target="_blank" rel="noopener noreferrer">
              <span>CSU AI Summer Camp <span className="award-detail">2nd place overall</span></span>
              <span aria-hidden="true">↗</span>
            </a>
          </li>
        </ul>
      </section>

      {/* RAM */}
      <section id="ram" className="about-section">
        <h3>ram</h3>
        <div className="ram">
          <div className="col">
            <h4>games</h4>
            <ul>
              <li><span className="t">VALORANT</span><span className="s">tactical 5v5 &middot; main grind</span></li>
              <li><span className="t">Aim Labs</span><span className="s">flick warmup &middot; nightly</span></li>
              <li><span className="t">Roblox</span><span className="s">infinite hours, no regrets</span></li>
            </ul>
          </div>
          <div className="col">
            <h4>music</h4>
            <TopTracks />
          </div>
          <div className="col">
            <h4>peripherals</h4>
            <ul>
              <li><span className="t">ULX Aceu</span><span className="s">mouse &middot; Lion</span></li>
              <li><span className="t">Wooting 60HE</span><span className="s">keyboard &middot; Gateron Magnetic Jade</span></li>
              <li><span className="t">Artisan Hien</span><span className="s">mousepad &middot; large &middot; soft</span></li>
              <li><span className="t">SIMGOT SuperMix 4</span><span className="s">iems</span></li>
              <li><span className="t">Dell G2723H</span><span className="s">monitor &middot; 280Hz</span></li>
            </ul>
          </div>
        </div>
      </section>

      {/* LORE */}
      <section id="lore" className="about-section">
        <h3>lore</h3>

        <div className="lore-grid">
          {lorePhotos.map((entry) => (
            <BrailleImage
              key={entry.artwork}
              {...entry}
              sizes={LORE_SIZES}
              realistic={realistic}
            />
          ))}
        </div>
      </section>

      <Footer />
    </div>);

}
