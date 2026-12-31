#!/bin/sh
set -eu

# Keep synthetic build commits off the migration and Pages branches.
branch=pilot/published
source=feature/content-migration
git fetch origin "$source"
revision=$(git rev-parse FETCH_HEAD)
parent=$revision
if git ls-remote --exit-code origin "refs/heads/$branch" >/dev/null; then
  git fetch origin "$branch"
  parent=$(git rev-parse FETCH_HEAD)
fi
previous_subject=$(git log -1 --format=%s "$parent")
while true; do
  if digest=$(node --env-file-if-exists=.env.local site/publication.js); then
    message="Build published archive $digest from $revision"
    if [ "$previous_subject" != "$message" ] || [ "${1:-}" = --force ]; then
      next_commit=$(git commit-tree "$revision^{tree}" -p "$parent" -m "$message")
      if git push origin "${next_commit}:refs/heads/$branch"; then
        parent=$next_commit
        previous_subject=$message
      elif [ "$#" -gt 0 ]; then
        exit 1
      fi
    fi
  else
    echo "Publication check failed" >&2
    if [ "$#" -gt 0 ]; then exit 1; fi
  fi
  if [ "$#" -gt 0 ]; then break; fi
  sh site/receive.sh || echo "Preview update failed. Will retry." >&2
  sleep 60
done
