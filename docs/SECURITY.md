# Security priorities

This is a public repository for a static site with no accounts, database, or server code of its own. Use this page to decide what deserves attention in a review.

## What matters

- **The Blob write token.** `BLOB_READ_WRITE_TOKEN` can replace the music list on the live site. It belongs only in GitHub Actions secrets and Vercel, never in the repository, a log, or a `NEXT_PUBLIC_*` variable.
- **GitHub workflows.** The music job can push to `main`, which deploys. Pull request workflows should keep read-only permissions and no secrets, and should not use `pull_request_target`.
- **Anything committed is public, including its history.** Before adding a photo or document, remove location data and private contact details.
- **Text from outside the site.** Track names come from a third-party feed. Render them as text, never as HTML.
- **New dependencies.** They run on visitors' machines and during the build, so each one needs a reason.

## What doesn't

- `NEXT_PUBLIC_SPOTIFY_CLIENT_ID` and `NEXT_PUBLIC_MUSIC_DATA_URL` are public by design.
- Theme settings and game scores in `localStorage` are harmless if a visitor edits them.
- Missing rate limits, CSRF protection, or login hardening: there is nothing here for them to protect.

The Spotify sign-in code in `lib/v2/spotify.ts` has no button today, but it still handles a `?code=` return and stores tokens in `localStorage`. Review it properly before turning it back on.
