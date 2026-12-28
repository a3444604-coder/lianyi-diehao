#!/usr/bin/env bash
# Usage: push-release-branch.sh '<glob>' <asset-name> <branch>
# Pushes a single build artifact to an orphan branch so a GitHub Actions
# ubuntu job can upload it to the GitHub Release (mac runners unavailable).
set -euo pipefail
pattern="$1"; asset="$2"; branch="$3"
file=$(ls $pattern | head -1)
test -n "$file"
cp "$file" "/tmp/$asset" || true
ls -lh "/tmp/$asset"
git config user.name "codemagic-ci"
git config user.email "ci@codemagic.io"
git checkout --orphan "$branch"
git rm -rf --cached . >/dev/null 2>&1 || true
cp "/tmp/$asset" "./$asset"
git add -f "$asset"
git commit -m "ci: $asset from Codemagic build ${CM_BUILD_ID:-unknown} commit ${CM_COMMIT:-unknown}"
git push -f origin "HEAD:$branch"
