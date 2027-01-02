// Screenshot pages at desktop and phone sizes, and fail on anything visibly broken.
// Usage: node screenshots.mjs --url http://127.0.0.1:3107 --out /tmp/shots / '/#about'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:3107' },
    out: { type: 'string', default: 'screenshots' },
  },
})
const paths = positionals.length ? positionals : ['/', '/#about']
const sizes = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
]

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined })
const problems = []

try {
  await mkdir(values.out, { recursive: true })
  for (const { name, ...device } of sizes) {
    for (const path of paths) {
      const label = `${name} ${path}`
      const context = await browser.newContext(device)
      const page = await context.newPage()
      page.on('pageerror', error => problems.push(`${label}: ${error.message}`))
      page.on('response', response => {
        // Vercel serves the analytics script, so it is always missing locally.
        if (response.status() >= 400 && !response.url().includes('/_vercel/')) {
          problems.push(`${label}: HTTP ${response.status()} ${response.url()}`)
        }
      })
      await page.goto(new URL(path, values.url).href, { waitUntil: 'networkidle' })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (overflow > 0) problems.push(`${label}: page scrolls sideways by ${overflow}px`)
      const file = join(values.out, `${name}-${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'}.png`)
      await page.screenshot({ path: file })
      console.log(file)
      await context.close()
    }
  }
} finally {
  await browser.close()
}

for (const problem of problems) console.error(`PROBLEM ${problem}`)
process.exitCode = problems.length ? 1 : 0
