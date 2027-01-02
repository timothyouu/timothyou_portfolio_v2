#!/usr/bin/env bash
# Every check a change must pass: types, tests, and the production build.
# CI runs this same file, so passing here should mean passing there.
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

python=python3
[ -x .venv/bin/python ] && python=.venv/bin/python

[ -d node_modules ] || { echo "Packages are missing. Run: npm ci"; exit 1; }
"$python" -c 'import requests; from vercel.blob import sync' 2>/dev/null || {
  echo "Python packages are missing. Run:"
  echo "  python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt"
  exit 1
}

logs="$(mktemp -d)"
trap 'rm -rf "$logs"' EXIT
failed=()

names=()
pids=()
start() {
  local name="$1"
  shift
  "$@" >"$logs/$name" 2>&1 &
  names+=("$name")
  pids+=("$!")
}

finish() {
  local i
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then
      echo "ok    ${names[$i]}"
    else
      echo "FAIL  ${names[$i]}"
      sed 's/^/      /' "$logs/${names[$i]}"
      failed+=("${names[$i]}")
    fi
  done
  names=()
  pids=()
}

# Regenerate route types first, or types left from a deleted page can fail the check.
start route-types npx next typegen
finish

start types npx tsc --noEmit
start unit-tests npm test
start vercel-skip-rule npm run test:vercel
start music-refresh "$python" -m unittest discover -s scripts -p 'test_*.py'
finish

# The build writes to .next, which the type check reads, so it runs last.
start build npm run build
finish

if [ "${#failed[@]}" -gt 0 ]; then
  echo "Failed: ${failed[*]}"
  exit 1
fi
echo "All checks passed."
