Deployment: https://euro-tongil.github.io/history/

All current-site styling is maintained in the root `styles.css` file.

All pages share the `<main class="content">` layout. Year and article pages also
share `<nav class="nav-bar">` navigation. Keep typography, responsive images,
overflow, anchor offsets, and mobile spacing in these shared rules.

See [Edit and publish a Year page](docs/year-page.md) for the isolated Astro build.
See [Isolated publishing](docs/pilot-publishing.md) for the pilot watcher and build measurements.

## Migration dry run

Use Node.js 22 or later and pnpm 10 from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm migrate --dry-run
pnpm test
```

The command reads the archive locally and assumes an empty DatoCMS project by
default. Offline runs make no network requests. Archive-wide runs are read-only. A successful
run can still list missing references. Review the proposed repairs and the
unresolved items separately. Downloads count local documents only. External links, including documents,
are recorded without fetching them.

Save the full report to a Git-ignored directory with these commands.

```sh
mkdir -p .migration
pnpm --silent migrate --dry-run --json > .migration/report.json
```

Each page and upload uses its repository path as its identity. The report
includes file hashes, anchors, original URLs, resolved paths and linked image
destinations. It counts CSS backgrounds once in the image inventory. The
[Free plan](https://www.datocms.com/pricing) projection assumes one record per
page and one transfer of each asset per uncached build. The monthly estimate
divides the bandwidth allowance by the measured size of all assets, rounded
down to whole transfers. API responses and other traffic reduce that ceiling.
Check actual usage and
[record limits](https://www.datocms.com/docs/content-modelling/record-block-limits-and-byte-size-limits)
after conversion.

### Compare with a local snapshot

To simulate a repeat import, pass `--snapshot .migration/snapshot.json` with
`--dry-run`. Supply a JSON object keyed by source path. This example represents
a page edited in the CMS after import.

```json
{
  "years/1944.html": {
    "id": "example-year-record",
    "importedSha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "importedVersion": "1",
    "currentVersion": "2"
  }
}
```

Use the source file's `sha256` and CMS version from the last successful import
and the latest CMS version for each record or upload. Store IDs and versions
as strings. A version mismatch always produces a conflict. With matching
versions, a changed hash plans an update and an unchanged hash plans a skip.
Paths absent from the snapshot count as creates. The command rejects invalid
entries, unknown paths and multiple paths mapped to the same record or upload.
Offline runs use the supplied versions.

### Verify the live inventory

Set `DATOCMS_CMA_READ_TOKEN` in the environment or Git-ignored `.env.local`.
Use a project token with Content Management API access and permission to view
all records and uploads in the primary environment.

```sh
pnpm migrate --dry-run --live
```

The client only allows GET requests. It compares the IDs and versions visible
to the token before and after the scan. The command fails if they change.
It reads current records including drafts. For uploads, the version is the
update timestamp and file checksum joined by a colon (`updated_at:md5`).

For a nonempty destination, also provide `--snapshot .migration/snapshot.json`
with a mapping for every visible archive record and upload. The live scan
counts `schema_migration` records toward the Free plan and checks their
versions separately. They do not need source mappings. Live versions replace
`currentVersion` in memory. The command stops on missing or duplicate mappings
to avoid reporting existing content as new. Neither mode applies repairs.

### Resume the Year page pilot

Use the complete 1944 and 1974 converters and their 24 pictures to check the
importer before expanding the rollout. The change list covers this pilot.
Counts, proposed repairs and unresolved references cover the full archive.
The pilot targets History (241823), environment `main`. It saves drafts only.

```sh
mkdir -p .migration
pnpm migrate --pilot --live --snapshot .migration/snapshot.json --dry-run
pnpm migrate --pilot --live --snapshot .migration/snapshot.json --write
```

The first command uses the GET-only token above. The second uses
`DATOCMS_CMA_SCHEMA_TOKEN` with record and upload write access. Add `--json`
for paths and versions. Keep one writer running at a time. Back up the snapshot
and reuse the same file across runs. For a fresh pilot the file can be absent.
Untracked matches are protected as conflicts. Review those manually before
accepting a new baseline.

After an interruption, repeat the pilot command. It checkpoints pending writes
before contacting the CMS and reconciles them on restart. The dry run performs
that reconciliation in memory. Resume before using the archive-wide report.
Review conflicts before publishing. Record updates require the last imported
version. Changed images use a new upload so published content and editorial
metadata stay intact. The snapshot keeps earlier uploads for reuse on revert.
Retained files use additional storage beyond the source archive estimate.
