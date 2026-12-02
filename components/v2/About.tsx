'use client'

import { useEffect, useState } from 'react'
import type { Track } from '@/data/v2/config'
import topTracksData from '@/data/v2/top-tracks.json'
import { fetchStoredTopTracks } from '@/lib/v2/top-tracks'
import { ABOUT_LORE_ASCII } from '@/data/v2/about-lore-ascii'
import AsciiImage from './AsciiImage'
import TopBar from './TopBar'
import Footer from './Footer'
import { titleCase } from '@/lib/utils'

const FALLBACK_TOP_TRACKS = topTracksData as Track[]

const PORTRAIT_SIZES = '(max-width: 384px) calc(100vw - 44px), 340px'
const LORE_SIZES = '(max-width: 760px) calc(50vw - 28px), (max-width: 1100px) calc(20vw - 26px), 194px'
const WIDE_LORE_SIZES = '(max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc(40vw - 40px), 400px'

const loadPortraitAscii = () => import('@/data/v2/about-portrait-ascii').then((module) => module.ABOUT_PORTRAIT_ASCII)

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

export default function About({ goTo, setSettingsOpen }: { goTo: (p: string) => void; setSettingsOpen: (fn: (o: boolean) => boolean) => void }) {
  return (
    <div className="shell">
      <TopBar current="about" goTo={goTo} setSettingsOpen={setSettingsOpen} />

      {/* HI */}
      <section id="about-top" className="about-section about-hi">
        <div className="bio">
          <h1>hi, i'm timmy.</h1>
          <p>
            I like building things end-to-end that solve a real problem and leave some kind of impact.
            My interests span full-stack engineering, AI/ML, and product thinking.
          </p>
          <p className="muted">
            Right now I'm deep in multi-agent orchestration and AI tooling, hitting hackathons,
            and side-questing on whatever catches my attention that week.
          </p>
          <p className="muted">
            I think the best software has a sense of humor. Usually 80% caffeinated with matcha.
          </p>
        </div>
        <div className="portrait">
          <AsciiImage
            loadAscii={loadPortraitAscii}
            asciiOnPhotoError
            caption="me"
            label="profile photo"
            imageSizes={PORTRAIT_SIZES}
            defaultUrl="/uploads/ChatGPT Image May 30, 2026, 10_08_52 PM.png"
            revealUrl="/uploads/timothy_ou_pfp_sqr.jpg" />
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
            <div className="role">Director &middot; Marketing &middot; Operations</div>
            <div className="org">FullyHacks, CSUF&apos;s annual hackathon</div>
            <div className="blurb">Sponsorships, logistics, and the brand identity people remember</div>
          </div>
        </div>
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
          {/* Row 1: wide + 3 normal = 5 units */}
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_o} caption="seattle skyline" label="scenic" defaultUrl="/uploads/ChatGPT Image May 30, 2026, 10_04_31 PM.png" revealUrl="/uploads/space_needle2-ebececc4.jpg" revealPosition="center 15%" className="wide" defer imageSizes={WIDE_LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_g} caption="taco trip" label="friends" defaultUrl="/uploads/ChatGPT Image May 30, 2026, 10_02_12 PM.png" revealUrl="/uploads/IMG_9129-2314c628.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_n} caption="teamlabs balls" label="scenic" defaultUrl="/uploads/balls-b97af91c.png" revealUrl="/uploads/balls-e2e8a6fe.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_h} caption="heytea run" label="friends" defaultUrl="/uploads/heytea_run-206cc889.png" revealUrl="/uploads/IMG_9035-2ce0c16b.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          {/* Row 2: wide + 3 normal = 5 units */}
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_u} caption="lahacks" label="hackathon" defaultUrl="/uploads/ChatGPT Image May 30, 2026, 09_58_42 PM.png" revealUrl="/uploads/IMG_8830-8458d277.JPG" revealPosition="center 50%" className="wide" defer imageSizes={WIDE_LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_i} caption="heytea selfie" label="friends" defaultUrl="/uploads/heytea_selfie-2552d041.png" revealUrl="/uploads/heytea_gang-b66fcda1.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_v} caption="diamondhacks" label="hackathon" defaultUrl="/uploads/ChatGPT Image May 30, 2026, 09_53_06 PM.png" revealUrl="/uploads/diamondhacks-ea5635d3.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_j} caption="photomatica" label="friends" defaultUrl="/uploads/photomatica-5bfb79ec.png" revealUrl="/uploads/photomatic-c91e334f.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          {/* Row 3: wide + 3 normal = 5 units */}
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_p} caption="uw cherry blossoms" label="scenic" defaultUrl="/uploads/cherryblossom-5e9c97c7.png" revealUrl="/uploads/uw_cherry_blossom2-39d93bd4.jpg" revealPosition="center 50%" className="wide" defer imageSizes={WIDE_LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_q} caption="field of light" label="scenic" defaultUrl="/uploads/field_of_lights-ece446d2.png" revealUrl="/uploads/light_field-8d968858.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_z} caption="figma boba" label="community" defaultUrl="/uploads/ChatGPT Image May 30, 2026, 09_42_25 PM.png" revealUrl="/uploads/figma_boba-d79270c6.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_k} caption="devfest la" label="friends" defaultUrl="/uploads/google_devfest-e7e44f60.png" revealUrl="/uploads/google_devfest-850e6b52.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          {/* Row 4: normal + wide + 2 normal = 5 units */}
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_r} caption="lone cypress" label="scenic" defaultUrl="/uploads/lonetree-d6cb89ac.png" revealUrl="/uploads/lone_cypress-2054df0d.JPEG" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_t} caption="snoqualmie falls" label="scenic" defaultUrl="/uploads/snoqualmie_fall_ultra_sparse.png" revealUrl="/uploads/snoqualmie_falls-24f9860d.jpg" revealPosition="center 50%" className="wide" defer imageSizes={WIDE_LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_w} caption="calhacks :: sf" label="hackathon" defaultUrl="/uploads/ChatGPT Image May 30, 2026, 09_33_03 PM.png" revealUrl="/uploads/calhacks_group-bc254ff6.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_l} caption="color me mine" label="friends" defaultUrl="/uploads/colormemine-461fd114.png" revealUrl="/uploads/color_me_mine-cb36f579.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          {/* Row 5: normal + wide + wide = 5 units */}
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_s} caption="palace of fine arts" label="scenic" defaultUrl="/uploads/palace-ed2d0035.png" revealUrl="/uploads/palace2-3032b520.jpg" revealPosition="center 50%" defer imageSizes={LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_m} caption="on the bus" label="friends" defaultUrl="/uploads/colorado_trip-977d27d0.png" revealUrl="/uploads/colorado_friends-86b3b37d.jpg" revealPosition="center 50%" className="wide" defer imageSizes={WIDE_LORE_SIZES} />
          <AsciiImage ascii={ABOUT_LORE_ASCII.lore_aa} caption="openai workshop" label="community" defaultUrl="/uploads/openai-e7d52668.png" revealUrl="/uploads/workshop_openai-f9208a43.jpg" revealPosition="center 50%" className="wide" defer imageSizes={WIDE_LORE_SIZES} />
        </div>
      </section>

      <Footer />
    </div>);

}
