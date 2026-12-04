#!/usr/bin/env bash

# Skip scratch-branch builds, but keep PR previews and non-GitHub previews eligible.
if [[ "${VERCEL_ENV:-}" == preview && "${VERCEL_GIT_PROVIDER:-}" == github && -z "${VERCEL_GIT_PULL_REQUEST_ID:-}" ]]; then
  echo "Skipping a GitHub preview without an open pull request."
  exit 0
fi

previous_sha="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [[ ! "$previous_sha" =~ ^[[:xdigit:]]{40}$ ]] || [[ "$previous_sha" == "$(git rev-parse HEAD)" ]]; then
  exit 1
fi

# Vercel uses a shallow clone, and the last deployment may predate many snapshots.
if ! git cat-file -e "$previous_sha^{commit}" 2>/dev/null; then
  git fetch --no-tags --depth=1 origin "$previous_sha" || exit 1
fi

# Compare with the last successful deployment so pending site changes still build.
if git diff --quiet "$previous_sha" HEAD -- . ':(exclude,top)data/v2/top-tracks-snapshot.json'; then
  echo "No portfolio changes since the last deployment."
  exit 0
fi
exit 1
