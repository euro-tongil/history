# Isolated publishing

Run `pnpm watch:pilot` from the repository root on one trusted machine with
Node 24, Git push access to origin, an authenticated GitHub CLI and
`DATOCMS_CDA_PUBLISHED_TOKEN` in the environment or .env.local. The same
published-only token is an Actions secret in euro-tongil/history. Keep
management tokens local. Start the server in another terminal.

```sh
python3 -m http.server 8173 --bind 127.0.0.1 --directory .migration/preview
```

Open <http://127.0.0.1:8173/history/> after the first successful download.
GitHub Pages still serves main from the repository root.

The watcher pins the pushed feature/content-migration revision at startup.
Restart after pushing code. It checks published page IDs and publication
times every minute while running. Publish the page after replacing an upload,
even if only the file changed. A draft save leaves the digest unchanged.
On change, a commit with the pinned tree goes to pilot/published, starting
the isolated workflow. Stopping the watcher pauses automation. On restart
it catches up with the current publication.

The watcher downloads the latest successful history artifact and switches
the local history symlink only after extraction succeeds. A failed build
leaves the previous release available. Inspect Actions, resolve the error,
then rerun the failed job or stop the watcher, run `pnpm watch:pilot --force`
to queue a fresh build and restart the watcher. Use `--once` to check and
queue only if changed. Run `sh site/receive.sh` for one download check.
Local releases in .migration/releases take about 82 MB each. Retain the
active symlink target when clearing old releases.

## Measurements for #13

Actions measured decoded API response bytes and original media bytes.
The eight-page [cold run](https://github.com/euro-tongil/history/actions/runs/52983813192)
used 111,919 + 3,260,902 bytes. Adding a temporary Year page and one
picture brought the [warm run](https://github.com/euro-tongil/history/actions/runs/52984053045)
to 112,632 + 0 bytes across 58 cached paths. Saving a draft left the artifact
byte-identical. A [401 test](https://github.com/euro-tongil/history/actions/runs/52984133183)
left the successful preview intact. The [recovery run](https://github.com/euro-tongil/history/actions/runs/52984300177)
used 112,630 + 20,683 bytes for the same-address replacement.

At 770 bytes per poll, 43,200 checks in 30 days cost about 33.3 MB.
One measured cold build and 300 warm builds plus those checks total
about 70.4 MB, or 0.71% of the 10 GB monthly budget. This estimates
payload volume, not billed traffic. GitHub cache and artifact transfers
are separate. Allow for editor traffic, retries, media changes and cache
eviction. Remeasure after the full import, including polling and the
roughly 81 MB of source assets. Compare with actual DatoCMS usage before
cutover.
