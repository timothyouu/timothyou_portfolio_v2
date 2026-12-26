import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const { values: options } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:3101' },
    baseline: { type: 'string' },
    samples: { type: 'string', default: '3' },
    json: { type: 'string' },
    'collect-only': { type: 'boolean' },
    device: { type: 'string' },
  },
})
const sampleCount = Number(options.samples)
assert(Number.isInteger(sampleCount) && sampleCount > 0, '--samples must be a positive integer')

const availableProfiles = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, cpu: 1 },
  { name: 'tablet', viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, cpu: 2 },
  { name: 'mobile', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, cpu: 4 },
  { name: 'compact', viewport: { width: 320, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, cpu: 4 },
]
const profiles = options.device ? availableProfiles.filter(profile => profile.name === options.device) : availableProfiles
assert(profiles.length > 0, '--device must be desktop, tablet, mobile, or compact')
const portrait = '.about-hi .portrait .ascii-frame'
const artworkLayer = ' :is(.ascii-original, .braille-art, .default-img)'
const photoLayer = ' :is(.braille-photo, .reveal)'
const latencyLimits = {
  desktop: { homeLcp: 1_000, aboutHeading: 300, aboutPortrait: 1_000 },
  tablet: { homeLcp: 1_500, aboutHeading: 400, aboutPortrait: 1_500 },
  mobile: { homeLcp: 2_000, aboutHeading: 500, aboutPortrait: 2_000 },
  compact: { homeLcp: 2_000, aboutHeading: 500, aboutPortrait: 2_000 },
}
const loreLimits = {
  desktop: { columns: 5, width: 384, bodyKiB: 1_000 },
  tablet: { columns: 3, width: 512, bodyKiB: 1_400 },
  mobile: { columns: 2, width: 512, bodyKiB: 1_400 },
  compact: { columns: 2, width: 384, bodyKiB: 1_000 },
}
const quietMs = 300
const timeout = 15_000
const kb = 1024
const timeoutOptions = { timeout }
const press = (locator, hasTouch) => hasTouch ? locator.tap() : locator.click()

const require = createRequire(import.meta.url)
let playwright
try {
  playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
} catch (error) {
  throw new Error('Playwright is required. Set PLAYWRIGHT_MODULE to an existing absolute module path.', { cause: error })
}

function isLocalAnalytics404(url, status) {
  return status === 404 && url.pathname === '/_vercel/insights/script.js'
    && ['127.0.0.1', 'localhost'].includes(url.hostname)
}

function watchLocalRequests(page, origin) {
  const inflight = new Set()
  const errors = []
  let lastChange = performance.now()
  page.on('request', request => {
    if (new URL(request.url()).origin !== origin) return
    inflight.add(request)
    lastChange = performance.now()
  })
  function finish(request) {
    if (inflight.delete(request)) lastChange = performance.now()
  }
  page.on('requestfinished', finish)
  page.on('requestfailed', request => {
    const reason = request.failure()?.errorText
    if (inflight.has(request) && reason && reason !== 'net::ERR_ABORTED') {
      errors.push([reason, new URL(request.url()).pathname].join(' '))
    }
    finish(request)
  })
  page.on('response', response => {
    if (new URL(response.url()).origin !== origin || response.status() < 400) return
    const url = new URL(response.url())
    if (isLocalAnalytics404(url, response.status())) return
    errors.push([response.status(), url.pathname].join(' '))
  })
  return {
    errors,
    async settle() {
      const deadline = performance.now() + 30_000
      while (inflight.size || performance.now() - lastChange < quietMs) {
        assert(performance.now() < deadline, 'Same-origin requests did not settle')
        await delay(40)
      }
    },
  }
}

// Keeps the page still through the site's own switch, so runs are comparable.
async function holdStill(context) {
  await context.addInitScript(() => {
    try { localStorage.setItem('portfolio-tweaks', JSON.stringify({ motion: false })) } catch {}
  })
}

async function createSession(browser, url, profile) {
  const { name, cpu, ...device } = profile
  const context = await browser.newContext({ ...device, serviceWorkers: 'block' })
  await holdStill(context)
  const page = await context.newPage()
  page.setDefaultTimeout(timeout)
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
  const traffic = watchLocalRequests(page, new URL(url).origin)
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(1000)
    const bench = { lcp: null, shifts: [], longTasks: [], aboutClick: null, aboutHeading: null }
    window.__portfolioBench = bench
    for (const [type, record] of [
      ['largest-contentful-paint', entry => { bench.lcp = entry.startTime }],
      ['layout-shift', entry => { if (!entry.hadRecentInput) bench.shifts.push(entry) }],
      ['longtask', entry => { bench.longTasks.push(entry) }],
    ]) {
      new PerformanceObserver(list => list.getEntries().forEach(record)).observe({ type, buffered: true })
    }
    document.addEventListener('click', event => {
      const button = event.target.closest('.topbar nav button')
      if (button?.textContent.trim() !== 'about') return
      bench.aboutClick = performance.now()
      function afterHeading() {
        if (!document.querySelector('#about-top h1')) {
          requestAnimationFrame(afterHeading)
          return
        }
        requestAnimationFrame(() => { bench.aboutHeading = performance.now() })
      }
      requestAnimationFrame(afterHeading)
    }, true)
  })
  return { context, page, traffic, pageErrors }
}

async function openHome(page, url) {
  const response = await page.goto(url, { waitUntil: 'load' })
  assert.equal(response?.status(), 200, 'Home document response')
  await page.locator('body.v2').waitFor({ state: 'attached' })
  await page.getByRole('heading', { level: 1, name: /timothy\s*ou/i }).waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => true))
  assert.equal(await page.locator('.project').count(), 5, 'Home shows five projects on the first page')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Home fits the viewport')
}

async function navigateV2(page, profile, name) {
  const menu = page.getByRole('button', { name: 'toggle navigation menu' })
  if (await menu.isVisible()) await press(menu, profile.hasTouch)
  await press(page.getByRole('button', { name, exact: true }), profile.hasTouch)
}

function assetKind(path, initiator, document) {
  if (document) return 'document'
  if (path.startsWith('/_next/image') || /\.(avif|gif|jpe?g|png|svg|webp|ico)$/i.test(path) || initiator === 'img') return 'image'
  if (/\.(woff2?|ttf|otf)$/i.test(path)) return 'font'
  if (/\.(m?js)$/i.test(path)) return 'js'
  if (/\.css$/i.test(path)) return 'css'
  return 'other'
}

async function readTimings(page) {
  return page.evaluate(() => {
    const readEntry = entry => ({
      name: entry.name,
      start: entry.startTime,
      end: entry.responseEnd,
      bodyBytes: entry.encodedBodySize,
      status: entry.responseStatus,
      transferBytes: entry.transferSize,
      initiator: entry.initiatorType,
      document: entry.entryType === 'navigation',
    })
    const bench = window.__portfolioBench
    let cls = 0
    let shiftWindowStart = -Infinity
    let previousShift = -Infinity
    let shiftWindowScore = 0
    for (const shift of bench.shifts) {
      if (shift.startTime - previousShift > 1_000 || shift.startTime - shiftWindowStart > 5_000) {
        shiftWindowStart = shift.startTime
        shiftWindowScore = 0
      }
      previousShift = shift.startTime
      shiftWindowScore += shift.value
      cls = Math.max(cls, shiftWindowScore)
    }
    return {
      assets: [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].map(readEntry),
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
      lcp: bench.lcp,
      dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,
      cls,
      longTaskBlocking: bench.longTasks.reduce((sum, entry) => sum + Math.max(0, entry.duration - 50), 0),
      fontPreloads: document.querySelectorAll('link[rel="preload"][as="font"]').length,
      aboutClick: bench.aboutClick,
      aboutHeading: bench.aboutHeading,
    }
  })
}

function summarizeAssets(assets, origin, since, until = Infinity) {
  const totals = Object.fromEntries(['document', 'js', 'css', 'font', 'image', 'other'].map(kind => [
    kind, { requests: 0, bodyBytes: 0, transferBytes: 0 },
  ]))
  const images = []
  let lastFinish = since
  for (const entry of assets) {
    const url = new URL(entry.name)
    if (url.origin !== origin || isLocalAnalytics404(url, entry.status) || entry.start < since || entry.start >= until) continue
    const kind = assetKind(url.pathname, entry.initiator, entry.document)
    const group = totals[kind]
    group.requests++
    group.bodyBytes += entry.bodyBytes
    group.transferBytes += entry.transferBytes
    lastFinish = Math.max(lastFinish, entry.end)
    if (kind === 'image') {
      images.push({ path: url.pathname + url.search, bodyBytes: entry.bodyBytes, status: entry.status })
    }
  }
  return { totals, images, lastFinishMs: lastFinish - since }
}

async function waitForImageLayer(page, selector, { inViewport = false, allowMissing = false } = {}) {
  const handle = await page.waitForFunction(({ selector, inViewport, allowMissing }) => {
    const layer = document.querySelector(selector)
    if (!layer || Math.abs(Number(getComputedStyle(layer).opacity) - 1) > 0.01) return false
    const bounds = layer.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return false
    if (inViewport && (bounds.bottom <= 0 || bounds.top >= innerHeight || bounds.right <= 0 || bounds.left >= innerWidth)) return false
    if (layer instanceof HTMLImageElement) {
      return layer.complete && layer.naturalWidth > 0 && { ready: performance.now(), src: layer.currentSrc }
    }
    const source = getComputedStyle(layer).backgroundImage.match(/^url\("(.*)"\)$/)?.[1]
    if (!source) return false
    const asset = performance.getEntriesByName(source).at(-1)
    if (!asset?.responseEnd) return false
    if (asset.responseStatus >= 400) return allowMissing && { ready: null, src: source }
    return { ready: performance.now(), src: source }
  }, { selector, inViewport, allowMissing }, timeoutOptions)
  const image = await handle.jsonValue()
  await handle.dispose()
  return image
}

function assertHttpErrors(traffic, allowLegacyAssets) {
  const isLegacyImage = error => /^404 \/uploads\/ChatGPT%20Image/.test(error)
  assert.deepEqual(traffic.errors.filter(error => !allowLegacyAssets || !isLegacyImage(error)), [], 'Same-origin HTTP errors')
}

async function measure(browser, url, profile, allowLegacyAssets) {
  const origin = new URL(url).origin
  const { context, page, traffic, pageErrors } = await createSession(browser, url, profile)
  try {
    await openHome(page, url)
    await traffic.settle()
    const home = await readTimings(page)
    assert(home.fcp > 0 && home.lcp > 0, 'First and largest contentful paint were observed')
    await navigateV2(page, profile, 'about')
    await page.locator('#about-top h1').waitFor()
    const defaultImage = await waitForImageLayer(page, portrait + artworkLayer, { inViewport: profile.name !== 'compact', allowMissing: allowLegacyAssets })
    await traffic.settle()
    const about = await readTimings(page)
    assert(about.aboutClick !== null && about.aboutHeading > about.aboutClick, 'About click and first heading frame were observed')
    assert.deepEqual(pageErrors, [], 'Performance run browser errors')
    assertHttpErrors(traffic, allowLegacyAssets)
    return {
      home: {
        fcpMs: home.fcp,
        lcpMs: home.lcp,
        dclMs: home.dcl,
        cls: home.cls,
        longTaskBlockingMs: home.longTaskBlocking,
        fontPreloads: home.fontPreloads,
        ...summarizeAssets(home.assets, origin, 0),
      },
      about: {
        headingMs: about.aboutHeading - about.aboutClick,
        portraitMs: defaultImage.ready === null ? null : defaultImage.ready - about.aboutClick,
        httpErrors: traffic.errors,
        longTaskBlockingMs: about.longTaskBlocking - home.longTaskBlocking,
        ...summarizeAssets(about.assets, origin, about.aboutClick),
      },
    }
  } finally {
    await context.close()
  }
}

async function waitForImages(page, selector, expected) {
  await page.waitForFunction(({ selector, expected }) => {
    const images = [...document.querySelectorAll(selector)]
    return images.length === expected && images.every(image => image.complete && image.naturalWidth > 0)
  }, { selector, expected }, timeoutOptions)
}

function median(values) {
  const sorted = values.toSorted((first, second) => first - second)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function makeSummary(runs) {
  const from = getValue => {
    const values = runs.map(getValue).filter(value => value !== null)
    return values.length ? median(values) : null
  }
  const round = value => value === null ? null : Math.round(value * 100) / 100
  return {
    'Home FCP ms': round(from(run => run.home.fcpMs)),
    'Home LCP ms': round(from(run => run.home.lcpMs)),
    'Home CLS': round(from(run => run.home.cls)),
    'Home JS KiB': round(from(run => run.home.totals.js.bodyBytes) / kb),
    'Home font KiB': round(from(run => run.home.totals.font.bodyBytes) / kb),
    'Home font preloads': from(run => run.home.fontPreloads),
    'About heading ms': round(from(run => run.about.headingMs)),
    'About portrait ms': round(from(run => run.about.portraitMs)),
    'About image KiB': round(from(run => run.about.totals.image.bodyBytes) / kb),
    'About image requests': from(run => run.about.totals.image.requests),
  }
}

function sourcePath(request, origin) {
  const url = new URL(request.path, origin)
  return url.searchParams.get('url') || url.pathname
}

async function verifyProjects(page, traffic, profile) {
  await press(page.getByRole('button', { name: 'next projects' }), profile.hasTouch)
  await page.locator('.project-title').filter({ hasText: 'Oculi' }).waitFor()
  await press(page.getByRole('button', { name: 'previous projects' }), profile.hasTouch)
  const row = page.locator('.project').filter({ hasText: "Ender's Bench" })
  await press(row.locator('.project-title'), profile.hasTouch)
  await waitForImages(page, '.project-preview-cover', 1)
  await traffic.settle()
  const origin = new URL(page.url()).origin
  const cover = summarizeAssets((await readTimings(page)).assets, origin, 0)
  const includesLedger = assets => assets.images.some(request => sourcePath(request, origin).includes('proj-ledger-street'))
  const preview = row.getByRole('button', { name: /toggle.*preview/i })
  if (profile.hasTouch) await press(preview, true)
  else await preview.hover()
  await waitForImages(page, '.project-preview-item img', 2)
  await row.locator('[data-preview="true"]').waitFor()
  assert.equal(await preview.getAttribute('aria-pressed'), 'true', 'Project preview opened')
  await traffic.settle()
  const expanded = summarizeAssets((await readTimings(page)).assets, origin, 0)
  assert(includesLedger(expanded), 'Project preview requested the Ledger Street mockup')
  if (profile.hasTouch) await press(preview, true)
  else await preview.press('Escape')
  assert.equal(await preview.getAttribute('aria-pressed'), 'false', 'Project preview closed')
  return { fetchedHiddenPreview: includesLedger(cover) }
}

async function verifySettings(page, profile) {
  await navigateV2(page, profile, 'open settings')
  const settings = page.locator('.settings-panel')
  await press(settings.getByRole('button', { name: 'dark', exact: true }), profile.hasTouch)
  await page.locator('body.dark').waitFor({ state: 'attached' })
  await settings.locator('select').selectOption({ label: 'IBM Plex Mono' })
  await page.evaluate(() => document.fonts.ready.then(() => true))
  assert.match(await page.locator('body').evaluate(body => body.style.getPropertyValue('--mono')), /ibm-plex-mono/)
  await press(settings.getByRole('button', { name: 'changelog' }), profile.hasTouch)
  await settings.locator('.changelog-entry').first().waitFor()
  await press(settings.locator('.settings-close'), profile.hasTouch)
  await settings.waitFor({ state: 'hidden' })
}

async function verifyLoreGallery(page, traffic, profile) {
  const tiles = page.locator('.lore-grid .braille-frame')
  const boxes = await tiles.evaluateAll(elements => elements.map(element => {
    const { width, height, top, left } = element.getBoundingClientRect()
    return { width, height, top, left }
  }))
  const { columns } = loreLimits[profile.name]
  const first = boxes[0]
  const close = (a, b) => Math.abs(a - b) < 1
  assert(Math.abs(first.width / first.height - 4 / 3) < 0.02, 'Lore tile aspect ratio')
  for (const [index, box] of boxes.entries()) {
    assert(close(box.width, first.width) && close(box.height, first.height), 'Lore tiles share a size')
    assert(close(box.left, boxes[index % columns].left), 'Lore tiles align down each column')
    assert(close(box.top, boxes[index - index % columns].top), 'Lore tiles align across each row')
    if (index % columns) assert(box.left >= boxes[index - 1].left + first.width - 1, 'Lore columns do not overlap')
    if (index >= columns) assert(box.top >= boxes[index - columns].top + first.height - 1, 'Lore rows do not overlap')
  }
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'About fits the viewport')
  const origin = new URL(page.url()).origin
  const sourcePaths = []
  for (const tile of await tiles.all()) {
    await tile.scrollIntoViewIfNeeded()
    const art = tile.locator('.ascii-original')
    await art.waitFor({ state: 'attached' })
    const src = await art.evaluate(async image => {
      await image.decode()
      return image.currentSrc
    })
    sourcePaths.push(new URL(src).pathname)
  }
  await traffic.settle()
  const { images } = summarizeAssets((await readTimings(page)).assets, origin, 0)
  const art = images.filter(({ path }) => sourcePaths.includes(path))
  assert.equal(new Set(sourcePaths).size, boxes.length, 'Every Lore tile loaded a unique artwork')
  assert.equal(art.length, boxes.length, 'Each Lore tile requested one artwork')
  assert.equal(await tiles.locator('.braille-photo, .braille-art').count(), 0, 'Scrolling alone defers photos and Braille')
  const widths = [...new Set(sourcePaths.map(path => Number(path.match(/-([0-9]+)[.]webp$/)?.[1])))]
  assert(widths.every(width => width > 0), 'Lore uses width-qualified artwork')

  const configTile = page.locator('.lore-grid').getByRole('button', { name: 'Toggle photo for figma config', exact: true })
  const reveal = () => profile.hasTouch ? configTile.tap() : configTile.press('Enter')
  await reveal()
  const photo = await waitForImageLayer(page,
    '.lore-grid [aria-label="Toggle photo for figma config"] .braille-photo', { inViewport: true })
  assert.equal(new URL(photo.src).searchParams.get('url'), '/uploads/figma-config-lore.webp',
    'Figma Config reveals its original photo')
  assert.equal(await configTile.getAttribute('aria-pressed'), 'true', 'Lore reflects the reveal state')
  await reveal()
  await page.waitForFunction(() => {
    const tile = document.querySelector('.lore-grid [aria-label="Toggle photo for figma config"]')
    return tile?.getAttribute('aria-pressed') === 'false'
  })
  return { requests: art.length, bodyBytes: art.reduce((total, image) => total + image.bodyBytes, 0), widths }
}

async function verifyLoreFallback(browser, url, profile) {
  const { name, cpu, ...device } = profile
  const context = await browser.newContext({ ...device })
  await holdStill(context)
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(timeout)
    const destination = new URL(url)
    destination.hash = 'about'
    const tile = '.lore-grid .braille-frame[aria-label="Toggle photo for palace of fine arts"]'
    await page.route('**/ascii-art/**/palace-of-fine-arts-photo-*.webp', route => route.abort())
    await page.goto(destination.href)
    await page.locator(tile).scrollIntoViewIfNeeded()
    await waitForImageLayer(page, tile + ' .braille-art', { inViewport: true })
    assert.equal(await page.locator(tile + ' .braille-photo').count(), 0, 'Braille fallback still defers the original photo')
    await page.route('**/braille/v1/palace-of-fine-arts-photo.webp', route => route.abort())
    await page.reload()
    await page.locator(tile).scrollIntoViewIfNeeded()
    const photo = await waitForImageLayer(page, tile + ' .braille-photo', { inViewport: true })
    assert.equal(new URL(photo.src).searchParams.get('url'), '/uploads/palace2-3032b520.jpg',
      'The original photo is still available if both artwork formats fail')
  } finally {
    await context.close()
  }
}

async function verifyAbout(page, traffic, url, profile, allowLegacyAssets) {
  const destination = new URL(url)
  destination.searchParams.set('verify', 'about')
  destination.hash = 'about'
  if (!profile.hasTouch) await page.mouse.move(0, 0)
  await page.goto(destination.href, { waitUntil: 'load' })
  await page.locator('#about-top h1').waitFor()
  assert.equal(new URL(page.url()).hash, '#about', 'About direct-load hash')
  await page.locator('body.dark').waitFor({ state: 'attached' })
  assert.match(await page.locator('body').evaluate(body => body.style.getPropertyValue('--mono')), /ibm-plex-mono/)
  const defaultLayer = portrait + artworkLayer
  await page.locator(defaultLayer).waitFor()
  if (allowLegacyAssets) await traffic.settle()
  const legacyPortrait404 = '404 /uploads/ChatGPT%20Image%20May%2030,%202026,%2010_08_52%20PM.png'
  const legacyPortraitUnavailable = allowLegacyAssets && traffic.errors.includes(legacyPortrait404)
  if (!legacyPortraitUnavailable) {
    await waitForImageLayer(page, defaultLayer, { inViewport: profile.name !== 'compact' })
  }
  const portraitFrame = page.locator(portrait)
  const braille = await portraitFrame.evaluate(frame => frame.classList.contains('braille-frame'))
  if (braille) {
    assert.equal(await portraitFrame.locator('.braille-photo').count(), 0, 'Portrait photo is deferred')
    assert.equal(await page.locator('.lore-grid :is(.ascii-original, .braille-art)').count(), 0, 'Offscreen Lore art stays deferred')
  }
  if (!profile.hasTouch || braille) {
    if (profile.hasTouch) await press(portraitFrame, true)
    else await portraitFrame.hover()
    await waitForImageLayer(page, portrait + photoLayer, { inViewport: true })
    if (braille && profile.hasTouch) {
      await press(portraitFrame, true)
      await waitForImageLayer(page, defaultLayer, { inViewport: true })
    } else if (braille) {
      await page.mouse.move(0, 0)
      await waitForImageLayer(page, defaultLayer, { inViewport: true })
    }
  }
  await page.locator('#experience .exp').first().waitFor()
  await page.locator('#community .card').first().waitFor()
  const music = page.locator('#ram .col').filter({ has: page.getByRole('heading', { name: 'music' }) })
  await music.locator('li').first().waitFor()
  await traffic.settle()

  const lore = '.lore-grid .ascii-frame:first-child'
  const firstFrame = page.locator(lore)
  const loreCount = await page.locator('.lore-grid .ascii-frame').count()
  const hasConfigTile = await page.getByRole('button', { name: 'Toggle photo for figma config', exact: true }).count() > 0
  assert.equal(loreCount, allowLegacyAssets && !hasConfigTile ? 19 : 20, 'About retains all Lore entries')
  const gallery = braille && hasConfigTile ? await verifyLoreGallery(page, traffic, profile) : undefined
  await firstFrame.scrollIntoViewIfNeeded()
  await firstFrame.getByText('seattle skyline').waitFor()
  if (braille) {
    await waitForImageLayer(page, lore + artworkLayer, { inViewport: true })
    assert.equal(await firstFrame.locator('.braille-photo').count(), 0, 'Lore photo is deferred')
    assert(await page.locator('.lore-grid :is(.ascii-original, .braille-art)').count() > 0, 'Lore art mounts near the viewport')
  } else {
    assert.equal(await firstFrame.locator('pre').evaluate(element => Number(getComputedStyle(element).opacity)), 1)
  }
  if (!profile.hasTouch || braille) {
    if (profile.hasTouch) await press(firstFrame, true)
    else await firstFrame.hover()
    await waitForImageLayer(page, lore + photoLayer, { inViewport: true })
    if (braille && profile.hasTouch) {
      await press(firstFrame, true)
      await waitForImageLayer(page, lore + artworkLayer, { inViewport: true })
    }
  }
  await navigateV2(page, profile, 'open settings')
  const settings = page.locator('.settings-panel')
  await press(settings.getByRole('button', { name: 'realistic', exact: true }), profile.hasTouch)
  await page.locator('body.reveal-realistic').waitFor({ state: 'attached' })
  await press(settings.locator('.settings-close'), profile.hasTouch)
  await firstFrame.scrollIntoViewIfNeeded()
  await waitForImageLayer(page, lore + photoLayer, { inViewport: true })
  await navigateV2(page, profile, 'home')
  await page.getByRole('heading', { level: 1, name: /timothy\s*ou/i }).waitFor()
  return gallery
}

async function verifyTerminal(page, traffic, profile) {
  await traffic.settle()
  const origin = new URL(page.url()).origin
  const scripts = async () => summarizeAssets((await readTimings(page)).assets, origin, 0).totals.js.requests
  const beforeTerminal = await scripts()
  if (profile.hasTouch) await press(page.getByRole('button', { name: 'open terminal' }), true)
  else await page.keyboard.press('Control+k')
  const terminal = page.getByRole('dialog', { name: 'terminal' })
  const command = terminal.getByRole('textbox', { name: 'Terminal command' })
  await command.waitFor()
  await terminal.getByText(/interactive shell/).waitFor()
  await traffic.settle()
  const afterTerminal = await scripts()

  async function run(input) {
    await command.fill(input)
    await command.press('Enter')
  }
  await command.fill('who')
  await command.press('Tab')
  assert.equal(await command.inputValue(), 'whoami', 'Terminal autocomplete')
  await command.press('Enter')
  await terminal.getByText(/junior cs @ cal state fullerton/).waitFor()
  await run('cd experience')
  await page.locator('#experience .exp').first().waitFor()
  await terminal.locator('.term-line.ok').getByText('cd ~/about/experience').waitFor()
  await page.waitForFunction(() => {
    const target = document.getElementById('experience')
    return target && Math.abs(target.getBoundingClientRect().top - 24) <= 3
  })
  await run('open enders-bench')
  await page.locator('.project.expanded').filter({ hasText: "Ender's Bench" }).waitFor()
  await run('open oculi')
  await page.locator('.project.expanded').filter({ hasText: 'Oculi' }).waitFor()

  await traffic.settle()
  const beforeSnake = await scripts()
  await run('snake')
  const snake = terminal.getByLabel('Snake playfield')
  await snake.waitFor()
  const firstPosition = await snake.locator('g').first().getAttribute('transform')
  const steer = terminal.getByRole('button', { name: 'Up', exact: true })
  if (profile.hasTouch) await press(steer, true)
  else await page.keyboard.press('ArrowUp')
  await page.waitForFunction(firstPosition => {
    const head = document.querySelector('[aria-label="Snake playfield"] g')
    return head && head.getAttribute('transform') !== firstPosition
  }, firstPosition)
  await traffic.settle()
  const afterSnake = await scripts()
  const quit = terminal.getByRole('button', { name: /Quit/ })
  await press(quit, profile.hasTouch)
  await command.waitFor()
  await run('tetris')
  await terminal.getByLabel('Tetris playfield').waitFor()
  await press(terminal.getByRole('button', { name: 'Hold piece' }), profile.hasTouch)
  await terminal.getByLabel(/Held .* piece/).waitFor()
  await press(quit, profile.hasTouch)
  await run('etch')
  const pad = terminal.getByLabel('Sketch pad')
  await pad.waitFor()
  const beforeDrawing = await pad.locator('path').getAttribute('d')
  if (profile.hasTouch) await press(pad, true)
  else await page.keyboard.press('ArrowRight')
  assert.notEqual(await pad.locator('path').getAttribute('d'), beforeDrawing, 'Etch Sketch draws on input')
  await press(quit, profile.hasTouch)
  await run('disc network')
  const dino = terminal.locator('.dino-game canvas')
  await dino.waitFor()
  if (profile.hasTouch) await press(dino, true)
  else await page.keyboard.press('Space')
  const close = terminal.getByRole('button', { name: 'close terminal' })
  if (!profile.hasTouch) await command.press('Escape')
  else if (await close.isVisible()) await press(close, true)
  else await press(terminal.locator('.hint .kbd'), true)
  await terminal.waitFor({ state: 'hidden' })
  await press(page.getByRole('button', { name: 'open terminal' }), profile.hasTouch)
  await terminal.getByText(/junior cs @ cal state fullerton/).waitFor()
  await command.press('Escape')
  await terminal.waitFor({ state: 'hidden' })
  return { terminalScriptRequests: afterTerminal - beforeTerminal, snakeScriptRequests: afterSnake - beforeSnake }
}

async function verifyArchive(page, profile) {
  await press(page.getByRole('button', { name: 'v1', exact: true }), profile.hasTouch)
  await page.waitForURL('**/v1')
  await page.getByRole('heading', { level: 1, name: /Hello, I.m Timothy/ }).waitFor()
  await waitForImages(page, 'img[alt="Timothy Ou"]', 1)

  async function openPage(name) {
    const menu = page.getByRole('button', { name: 'Open navigation menu', exact: true })
    if (await menu.isVisible()) await press(menu, profile.hasTouch)
    await press(page.getByRole('link', { name, exact: true }), profile.hasTouch)
    await page.waitForURL('**/v1/' + name.toLowerCase())
  }
  async function checkGalleryImage(name) {
    const image = page.getByRole('img', { name, exact: true })
    await image.scrollIntoViewIfNeeded()
    await image.evaluate(async element => {
      await element.decode()
      if (!element.naturalWidth) throw new Error('The archive gallery image did not decode')
    })
  }

  await openPage('Projects')
  const next = page.getByRole('button', { name: 'Next', exact: true })
  const projectTitle = page.getByRole('heading', { level: 2 }).first()
  await projectTitle.waitFor()
  const first = await projectTitle.innerText()
  await press(next, profile.hasTouch)
  const second = await projectTitle.innerText()
  assert.notEqual(second, first, 'Archive project carousel advanced')
  await checkGalleryImage(second)

  await openPage('About')
  await waitForImages(page, 'img[alt="Timothy Ou"]', 1)
  const location = page.getByText(/^Location: /)
  const firstLocation = await location.innerText()
  await checkGalleryImage(firstLocation.slice('Location: '.length))
  await press(next, profile.hasTouch)
  const secondLocation = await location.innerText()
  assert.notEqual(secondLocation, firstLocation, 'Archive photo carousel advanced')
  await checkGalleryImage(secondLocation.slice('Location: '.length))

  await openPage('Skills')
  for (const name of ['Programming Languages & Frameworks', 'Programming Tools', 'Other Skills']) {
    await page.getByRole('heading', { name, exact: true }).waitFor()
  }
  await press(page.getByRole('link', { name: 'Switch to v2 portfolio' }), profile.hasTouch)
  await page.waitForURL(url => url.pathname === '/')
  await page.locator('body.v2 .shell h1').waitFor()
  await page.getByRole('button', { name: 'Open terminal', exact: true }).waitFor()
}

async function smoke(browser, url, profile, allowLegacyAssets) {
  const { context, page, traffic, pageErrors } = await createSession(browser, url, profile)
  let step = 'Home'
  try {
    await openHome(page, url)
    step = 'project preview'
    const projects = await verifyProjects(page, traffic, profile)
    step = 'settings'
    await verifySettings(page, profile)
    step = 'About'
    const gallery = await verifyAbout(page, traffic, url, profile, allowLegacyAssets)
    step = 'terminal'
    const terminal = await verifyTerminal(page, traffic, profile)
    step = 'v1 archive'
    await verifyArchive(page, profile)
    await traffic.settle()
    assert.deepEqual(pageErrors, [], 'Smoke run browser errors')
    assertHttpErrors(traffic, allowLegacyAssets)
    if (gallery) {
      step = 'Lore artwork fallback'
      await verifyLoreFallback(browser, url, profile)
    }
    return { ...projects, ...terminal, gallery }
  } catch (error) {
    error.stack = [step, page.url(), error.stack].join(' / ')
    throw error
  } finally {
    await context.close()
  }
}

function verifyBudgets(current, baseline, profile) {
  const violations = []
  function check(condition, name) {
    if (!condition) violations.push(name)
  }
  for (const sample of current.samples) {
    check(sample.home.fontPreloads <= 1, 'Home declares at most one font preload')
    check(sample.home.totals.js.bodyBytes <= 180 * kb, 'Home JavaScript transfers at most 180 KiB')
    check(sample.home.totals.font.bodyBytes <= 48 * kb, 'Home fonts transfer at most 48 KiB')
    check(sample.home.cls <= 0.10, 'Home layout shift stays at or below 0.10')
    check(sample.home.totals.image.requests === 0, 'Home loads no project images before interaction')
    check(sample.about.totals.image.requests <= 6, 'About initial navigation starts at most six image requests')
    check(sample.about.totals.image.bodyBytes <= 1024 * kb, 'About initial images transfer at most 1 MiB')
    if (sample.about.images.some(image => image.path.startsWith('/ascii-art/'))) {
      check(sample.about.images.length === 1 && /^\/ascii-art\/v[1-5]\/portrait-(384|640|768|1024)\.webp$/.test(sample.about.images[0].path),
        'About only requests the responsive portrait illustration before interaction')
      check(sample.about.totals.image.bodyBytes <= 192 * kb, 'Portrait illustration transfers at most 192 KiB')
    }
    if (sample.about.images.some(image => image.path.startsWith('/braille/'))) {
      check(sample.about.images.length === 1 && sample.about.images[0].path === '/braille/v1/portrait.webp',
        'About only requests the Braille portrait before interaction')
      check(sample.about.totals.image.bodyBytes <= 56 * kb, 'Braille portrait transfers at most 56 KiB')
    }
  }
  check(!current.interactions.fetchedHiddenPreview, 'Expanded cover waits for interaction before loading hidden preview media')
  check(current.interactions.terminalScriptRequests > 0, 'First terminal open fetches its deferred script')
  check(current.interactions.snakeScriptRequests > 0, 'First Snake command fetches a deferred script')
  const gallery = current.interactions.gallery
  const lore = loreLimits[profile]
  check(gallery?.widths.length === 1 && gallery.widths[0] === lore.width, 'Lore selects the responsive width for this viewport')
  check(gallery?.bodyBytes > 0 && gallery.bodyBytes <= lore.bodyKiB * kb,
    'All 20 Lore illustrations transfer at most ' + lore.bodyKiB + ' KiB combined')
  const candidate = current.median
  const latency = latencyLimits[profile]
  check(candidate['Home LCP ms'] <= latency.homeLcp, ['Home median LCP passes the', latency.homeLcp, 'ms lab limit'].join(' '))
  check(candidate['About heading ms'] <= latency.aboutHeading, ['About median heading passes the', latency.aboutHeading, 'ms lab limit'].join(' '))
  check(candidate['About portrait ms'] !== null && candidate['About portrait ms'] <= latency.aboutPortrait,
    ['About median portrait load passes the', latency.aboutPortrait, 'ms lab limit'].join(' '))
  if (baseline) {
    const original = baseline.median
    check(candidate['Home JS KiB'] <= original['Home JS KiB'] + 1, 'Home JavaScript grows by at most 1 KiB versus baseline')
    check(candidate['Home font KiB'] <= original['Home font KiB'], 'Home font bytes stay within baseline')
    check(candidate['About image KiB'] <= original['About image KiB'], 'Initial About image bytes stay within baseline')
    if (baseline.interactions?.gallery) {
      check(gallery?.bodyBytes <= baseline.interactions.gallery.bodyBytes, 'Lore image bytes stay within baseline')
    }
  }
  return [...new Set(violations)]
}

const builds = options.baseline
  ? [{ name: 'baseline', url: options.baseline, allowLegacyAssets: true }, { name: 'candidate', url: options.url }]
  : [{ name: 'candidate', url: options.url, allowLegacyAssets: options['collect-only'] }]
const browser = await playwright.chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE })
const results = {}
let failed = false
try {
  for (const profile of profiles) {
    const entries = Object.fromEntries(builds.map(build => [build.name, { url: build.url, samples: [], errors: [] }]))
    results[profile.name] = entries
    const run = async (build, label, action) => {
      try {
        return await action()
      } catch (error) {
        failed = true
        const message = [profile.name, build.name, label, error.stack || error.message].join(' / ')
        entries[build.name].errors.push(message)
        console.error(message)
      }
    }
    for (const build of builds) {
      console.error([profile.name, build.name, 'smoke and server warmup'].join(' / '))
      const interactions = await run(build, 'functional smoke', () => smoke(browser, build.url, profile, build.allowLegacyAssets))
      if (interactions) entries[build.name].interactions = interactions
      await run(build, 'performance warmup', () => measure(browser, build.url, profile, build.allowLegacyAssets))
    }
    for (let sample = 0; sample < sampleCount; sample++) {
      const order = sample % 2 ? builds.toReversed() : builds
      for (const build of order) {
        console.error([profile.name, build.name, ['sample', sample + 1, 'of', sampleCount].join(' ')].join(' / '))
        const timings = await run(build, 'performance sample', () => measure(browser, build.url, profile, build.allowLegacyAssets))
        if (timings) entries[build.name].samples.push(timings)
      }
    }
    const medians = {}
    for (const { name } of builds) {
      const build = entries[name]
      if (!build.samples.length) continue
      build.median = makeSummary(build.samples)
      medians[name] = build.median
    }
    console.log(profile.name)
    console.table(medians)
    const gallery = entries.candidate.interactions?.gallery
    if (gallery) console.log('Lore: ' + gallery.requests + ' images, ' + (gallery.bodyBytes / kb).toFixed(1) + ' KiB, widths ' + gallery.widths.join(', '))
    const candidate = entries.candidate
    if (!options['collect-only'] && candidate.median && candidate.interactions) {
      candidate.budgetViolations = verifyBudgets(candidate, entries.baseline?.median ? entries.baseline : null, profile.name)
      for (const message of candidate.budgetViolations) console.error([profile.name, message].join(' / '))
      failed ||= candidate.budgetViolations.length > 0
    }
  }
  if (options.json) {
    await writeFile(options.json, JSON.stringify({ browser: browser.version(), sampleCount, profiles, results }, null, 2) + '\n')
  }
} finally {
  await browser.close()
}
process.exitCode = failed ? 1 : 0
