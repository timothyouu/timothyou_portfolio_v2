import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const script = fileURLToPath(new URL('./ignore-music-snapshot-build.sh', import.meta.url))

test('combines GitHub preview filtering with the last-deployed music snapshot check', (t) => {
  const workspace = mkdtempSync(join(tmpdir(), 'portfolio-vercel-ignore-'))
  t.after(() => rmSync(workspace, { recursive: true, force: true }))
  const repo = join(workspace, 'source')
  mkdirSync(repo)

  function git(...args) {
    const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr || String(result.error ?? ''))
    return result.stdout.trim()
  }

  function commit(message) {
    git('add', '-A')
    git('commit', '--quiet', '-m', message)
    return git('rev-parse', 'HEAD')
  }

  function expectStatus(label, expected, settings = {}, cwd = repo) {
    const env = { ...process.env }
    for (const key of ['VERCEL_ENV', 'VERCEL_GIT_PROVIDER', 'VERCEL_GIT_PULL_REQUEST_ID', 'VERCEL_GIT_PREVIOUS_SHA']) {
      delete env[key]
    }
    const result = spawnSync('bash', [script], {
      cwd,
      env: { ...env, ...settings },
      encoding: 'utf8',
    })
    assert.equal(result.status, expected, `${label}: ${result.stderr || String(result.error ?? '')}`)
  }

  git('init', '--quiet', '--initial-branch=main')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Vercel Ignore Test')
  mkdirSync(join(repo, 'data', 'v2'), { recursive: true })
  const snapshot = join(repo, 'data', 'v2', 'top-tracks-snapshot.json')
  const page = join(repo, 'page.txt')
  writeFileSync(snapshot, '[]')
  writeFileSync(page, 'original')
  const deployed = commit('Initial deployment')
  const githubPreview = { VERCEL_ENV: 'preview', VERCEL_GIT_PROVIDER: 'github' }
  const openPR = { ...githubPreview, VERCEL_GIT_PULL_REQUEST_ID: '42' }
  const production = { VERCEL_ENV: 'production', VERCEL_GIT_PROVIDER: 'github' }

  writeFileSync(snapshot, '[1]')
  const snapshotOnly = commit('Music refresh')
  git('branch', 'snapshot-only', snapshotOnly)
  expectStatus('production snapshot only skips', 0, { ...production, VERCEL_GIT_PREVIOUS_SHA: deployed })
  expectStatus('open PR snapshot only skips', 0, { ...openPR, VERCEL_GIT_PREVIOUS_SHA: deployed })

  writeFileSync(page, 'updated')
  commit('Update the site')
  writeFileSync(snapshot, '[2]')
  const head = commit('Another music refresh')

  expectStatus('branch without a PR skips', 0, { ...githubPreview, VERCEL_GIT_PREVIOUS_SHA: deployed })
  expectStatus('open PR with pending page changes builds', 1, { ...openPR, VERCEL_GIT_PREVIOUS_SHA: deployed })
  expectStatus('production with pending page changes builds', 1, { ...production, VERCEL_GIT_PREVIOUS_SHA: deployed })
  expectStatus('first production deployment builds', 1, production)
  expectStatus('first open PR deployment builds', 1, openPR)
  expectStatus('manual preview remains eligible', 1, { VERCEL_ENV: 'preview' })
  expectStatus('same SHA rebuild remains eligible', 1, { ...production, VERCEL_GIT_PREVIOUS_SHA: head })
  expectStatus('invalid baseline fails open', 1, { ...production, VERCEL_GIT_PREVIOUS_SHA: 'invalid' })

  for (const [branch, expected] of [['main', 1], ['snapshot-only', 0]]) {
    const checkout = join(workspace, branch)
    git('clone', '--quiet', '--depth=1', '--branch', branch, pathToFileURL(repo).href, checkout)
    const baseline = spawnSync('git', ['cat-file', '-e', deployed + '^{commit}'], { cwd: checkout })
    assert.notEqual(baseline.status, 0, 'the fixture must start without the deployed commit')
    expectStatus('shallow checkout for ' + branch, expected, { ...production, VERCEL_GIT_PREVIOUS_SHA: deployed }, checkout)
  }
})
