# Timothy Ou's portfolio

The public site at https://timothyou.dev, hosted on Vercel. The current design is v2 at `/`, one page that switches between home and about by hash (`/#about`). The older v1 stays available under `/v1`.

## Commands

Set up once per checkout or worktree:

```bash
npm ci
python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt
```

- `npm run dev` starts the site on port 3000. No environment variables are needed: music falls back to the committed list.
- `scripts/check.sh` runs the types, all tests, and the production build. Run it before pushing. CI runs the same file on every pull request.
- To see a change working in a browser, follow `.claude/skills/verify/SKILL.md`.

## Constraints

- **Merging to `main` deploys the live site.** Only Tim decides when to merge.
- **The daily music job pushes straight to `main`.** `.github/workflows/update-top-tracks.yml` commits `data/v2/top-tracks-snapshot.json`, so a branch rule that requires pull requests or checks on `main` would block it unless the job gets an exception.
- **Don't edit `data/v2/top-tracks-snapshot.json`.** The job owns it, and Vercel skips the build when it is the only change. Edit `data/v2/top-tracks.json` to change the fallback list.
- **Don't run `scripts/update_top_tracks.py` with the real Blob token.** It replaces the list on the live site.
- **`public/` is almost at its limit.** A test caps it at 100 MB and it is within about 0.1 MB of that. Shrink or remove something before adding images.

## Traps

- Files under `public/braille/v*/` and `public/ascii-art/v*/` are cached by browsers for a year. Changed artwork needs a new version folder, which must also match the pattern in `next.config.ts`.
- `NEXT_PUBLIC_*` values are fixed at build time. Changing one in Vercel does nothing until the next deployment.
- The site version shown to visitors comes from the first entry in `data/v2/changelog.ts`.
- Branches get a Vercel preview only while they have an open pull request.
- Performance limits, and how they are measured, are in `scripts/PORTFOLIO_PERFORMANCE.md`.

Security priorities are in `docs/SECURITY.md`.
