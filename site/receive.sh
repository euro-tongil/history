#!/bin/sh
set -eu

# Serve only completed, successful artifacts. Keep the old symlink until the
# download and extraction have both finished, even on the first run after a crash.
run=$(gh run list --branch pilot/published --event push --status success \
  --limit 1 --json databaseId --jq '.[0].databaseId // empty')
[ -n "$run" ] || exit 0
root=$PWD/.migration
link=$root/preview/history
[ "$(readlink "$link" || true)" != "$root/releases/$run" ] || exit 0
mkdir -p "$root/preview" "$root/releases"
if [ ! -d "$root/releases/$run" ]; then
  stage=$(mktemp -d "$root/releases/incoming.XXXXXX")
  gh run download "$run" --name history --dir "$stage"
  test -s "$stage/index.html"
  mv "$stage" "$root/releases/$run"
fi
node --input-type=module - "$root/releases/$run" "$link" <<'JS'
import { renameSync, symlinkSync } from "node:fs";
const [target, link] = process.argv.slice(2);
const staging = link + "." + process.pid;
symlinkSync(target, staging);
renameSync(staging, link);
JS
echo "Serving archive run $run in .migration/preview/history"
