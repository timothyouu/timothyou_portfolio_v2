---
name: verify
description: Check a portfolio change by running the real site and using it on desktop and phone sizes. Use before calling any visible or behavioral change done.
---

# Verify a portfolio change

1. **Run the checks.** `scripts/check.sh` must pass. It also makes the production build used below.

2. **Start that build** on a port nothing else is using. Run Next directly, because stopping `npm start` can leave the server behind:

   ```bash
   node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3107 & server=$!
   ```

3. **Point the browser scripts at Playwright and Chrome.** Playwright isn't a dependency of this repo, so use a copy already on the machine, and don't install one without asking Tim:

   ```bash
   export PLAYWRIGHT_MODULE="$(ls -d ~/projects/*/node_modules/playwright ~/.npm/_npx/*/node_modules/playwright 2>/dev/null | head -1)"
   export CHROMIUM_EXECUTABLE="$(command -v google-chrome || command -v chromium)"
   ```

4. **Take screenshots** of every page the change touches, then open and look at them:

   ```bash
   node .claude/skills/verify/screenshots.mjs --url http://127.0.0.1:3107 --out "$(mktemp -d)" / '/#about'
   ```

   It captures desktop and phone sizes, and fails on page errors, failed requests, or sideways scrolling.

5. **Use what changed** the way a visitor would: click it, type in it, resize it. Check dark mode too if colors changed.

6. **Check for regressions elsewhere** when a change reaches shared code, navigation, images, or the terminal:

   ```bash
   npm run test:browser -- --url http://127.0.0.1:3107 --samples 1 --collect-only --device mobile
   ```

   Repeat with `--device desktop`. For speed or page-weight changes, follow `scripts/PORTFOLIO_PERFORMANCE.md` instead, without `--collect-only`.

7. **Stop the server you started**: `kill` the process id from step 2. A new shell won't remember `$server`, so note the number.

Report what you did, show the screenshots, and say what you did not check.
