# Portfolio browser performance

Use the same Node version, dependencies, and build configuration in both
worktrees. Use matching optional music data configuration.

## Baseline production server

~~~sh
npm run build
npm start -- --hostname 127.0.0.1 --port 3100
~~~

## Candidate production server

~~~sh
npm run build
npm start -- --hostname 127.0.0.1 --port 3101
~~~

## Run the comparison

Run the verifier from the candidate worktree with an existing Playwright module
and its Chromium browser. It uses the project's Playwright module if available,
or the absolute module path specified by PLAYWRIGHT_MODULE. CHROMIUM_EXECUTABLE
can point to an already installed Chromium executable.

~~~sh
PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright \
  npm run test:browser -- \
  --baseline http://127.0.0.1:3100 --url http://127.0.0.1:3101 \
  --samples 3 --json /tmp/portfolio-performance.json
~~~

Omit the baseline URL to check a single build against absolute budgets. Pass
`--collect-only` to run the functional checks and collect measurements without
enforcing the budgets. Pass `--device desktop`, `--device tablet`, `--device mobile`,
or `--device compact` to run a single profile during debugging.

## What it measures

- Desktop at 1440 x 900 CSS pixels and 1x CPU speed, touch tablet at 820 x 1180
  and 2x CPU slowdown, and touch phones at 390 x 844 and 320 x 740 with 4x CPU
  slowdown. For local builds, Chromium uses an unthrottled localhost network.
- Each timed sample starts in a fresh browser context with a cold browser cache.
  The verifier first warms each origin so first-run image optimization and server
  startup do not dominate the timed samples. It alternates build order by sample.
- Home uses browser-reported first and largest contentful paint, cumulative
  layout shift, long tasks, font preloads, and asset requests. About heading time
  starts at the click and ends at the animation frame after the heading enters
  the document. Portrait time ends when the default layer is visible in the
  viewport and its image resource is ready. On the compact profile, the default
  portrait can sit below the first viewport, so this measures resource readiness.
- Asset counts and bytes use same-origin Resource Timing entries and encoded
  response body size. Raw samples include estimated transfer size with headers,
  image request paths, and HTTP errors. The initial About phase ends after
  same-origin requests are quiet for 300 ms, before scrolling or revealing a
  photo.
- Functional checks cover Home project pagination and previews, settings and
  persistence, About deep links and photo modes, terminal navigation, history
  and autocomplete, four games, decoded images in both v1 galleries, the v1
  Skills page, and the return to v2.
- Lore checks all 20 tiles for decoding, 4:3 geometry, row and column alignment,
  and horizontal overflow. Scrolling should request one responsive artwork per
  tile and defer both color photos and Braille. The Figma Config tile verifies
  the original photo and toggle state with keyboard or touch. A separate
  browser session blocks the Palace ASCII, then its Braille fallback too, to verify both
  recovery steps.

The baseline allows the known localhost HTTP 404s from old unescaped About image
filenames and records them in the JSON. The unavailable baseline default portrait
has a null timing and its layout is checked without waiting for the missing
asset. Localhost Vercel Analytics script 404s are ignored.

## Regression limits

Home may transfer 180 KiB of JavaScript and 48 KiB of fonts, with at most one
font preload. About may download up to six image responses totaling
1 MiB before the visitor scrolls on About. Home layout shift must stay at or
below 0.10. Project images wait for an expanded card, and secondary previews,
the terminal, and Snake fetch assets on first use. A complete scroll through Lore
may transfer up to 1,000 KiB of artwork on desktop and compact phone (384 px
variants) or 1,400 KiB on tablet and standard phone (512 px variants).
Comparison mode also limits Home JavaScript growth to 1 KiB and prevents
increases in font, initial About image, and available Lore image measurements.

| Median ceiling | Desktop | Tablet | Mobile |
| --- | ---: | ---: | ---: |
| Home largest contentful paint | 1,000 ms | 1,500 ms | 2,000 ms |
| About heading | 300 ms | 400 ms | 500 ms |
| About default portrait | 1,000 ms | 1,500 ms | 2,000 ms |

The compact phone shares the mobile timing ceilings. These ceilings are local
lab regression checks. Browser field performance and real-device timing can
differ.

## Responsive Lore regression check

Each gallery image is still a 4:3 responsive WebP. With the full gallery
scrolled into view, the standard phone and tablet profiles now select the
512 px versions and transfer 1,274.8 KiB of artwork, down from 2,579.6 KiB.
Desktop and compact phone select the existing 384 px versions at 861.3 KiB.
The measurement excludes the separate portrait and any explicitly revealed
color photos.

## December 2, 2026 verification

Baseline `f0d49aa` and branch `codex/portfolio-performance` were built locally
with Node 22.14.0 and Next.js 16.2.9. Chromium 149 collected three samples per
profile and build. These medians use the frozen timed verifier.

| Profile | Home LCP | Home CLS | About heading | Candidate portrait | Candidate initial About images |
| --- | ---: | ---: | ---: | ---: | ---: |
| Desktop | 100 → 96 ms | 0.22 → 0.00 | 441.1 → 50.7 ms | 315.1 ms | 37.28 KiB |
| Tablet | 116 → 104 ms | 0.00 → 0.00 | 684.4 → 75.0 ms | 534.9 ms | 116.03 KiB |
| Mobile | 176 → 168 ms | 0.00 → 0.00 | 1384.9 → 135.9 ms | 1041.6 ms | 195.18 KiB |

All profiles went from 40 initial About image requests and 95,999.84 KiB of
image responses to two requests. Home JavaScript fell from 282.30 to 186.20
KiB and fonts from 142.75 to 39.53 KiB, with one remaining font preload.

### Integration handoff

- About requests responsive portraits immediately and loads Lore tile media
  near the viewport. The 34 ASCII assets matched the baseline byte for byte
  after splitting their modules. Browser checks exercised both reveal modes,
  sizing on narrow screens, and the matcha Easter egg.
- Home applies its default styles before hydration. Optional fonts, terminal
  features, and project previews load on use. The v1 gallery uses image sizes
  that follow the card width. Terminal navigation waits for React to commit
  the destination before scrolling or opening a project.
- The production build, 113 Jest tests, all five route responses, all seven
  comma-named image optimization endpoints, and candidate browser smoke and
  budgets on all three profiles passed. The old local default portrait was
  unavailable for timing. Two baseline-only smoke sessions timed out on that
  layer during the frozen run. The timed samples completed independently.
  Both touch-profile reruns passed after the legacy-only smoke adjustment.
- The daily music workflow now uses a sparse checkout while retaining commit
  history for rebasing. The local clone fixture reduced the Git pack from
  254.91 MiB to 0.25 MiB. The workflow preserved a concurrent site edit and
  skipped an unchanged snapshot. Eight Python tests passed with a fail-on-use
  Blob SDK shim. The Vercel ignore rule passed eight local history fixtures.
  Hosted Actions and deployment are pending.
