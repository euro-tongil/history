# Edit and publish a Year page

[Issue #6](https://github.com/euro-tongil/history/issues/6) adds a Year page
model and an isolated Astro build. The existing archive and GitHub Pages
configuration stay in place. The [Index and navigation](https://github.com/euro-tongil/history/issues/12)
use the same ordered set of published Year pages. Both navigation bars skip
gaps. The first and last published years set the date range. The last year
is automatically bold, followed by the next calendar year as plain text.
Select **Featured year** to keep a year bold as newer years appear. The
2013 link also keeps its historical underline.

## Edit the Index

After applying the [Index migration](../schema/1798670535_indexPage.js),
open **Index → Body** to edit the introduction, early history, references and
links. Leave the heading and year list out of Body. Save a draft to review
changes and publish the Index independently of Year pages.

Run `node migration/index.js --dry-run` for the original authored content
and historical Featured years. This writes nothing to DatoCMS. Once the
Index record and linked Articles are published, run
`ARCHIVE_INDEX=1 ARCHIVE_ARTICLES=1 pnpm build` to include both in the
isolated build. Only published pages are available, so some authored links
will be unavailable during the partial pilot. The build stops if the
published Index body is missing.
The default pilot build keeps working before the migration is applied.

The offline publication test simulates a 2027 draft and publication.
In a local build with the 93 archive years and a sample 2027, browser
checks at 390 and 1366 pixels followed Index → 2026 → 2027 → 2026 → Index
using both navigation bars. The Index fit both widths.

### DatoCMS verification for #12

On 2026-12-31 the Index migration ran in a temporary sandbox and then on
Euro Tongil History (241823), `main`. The published Index matched the source
text and link destinations, with two bookmarks and seven pictures backed by
nine uploads. The published delivery API build included the two current
Year pages, 1944 and 1974. GitHub Pages was unchanged.

In the sandbox, an Index edit survived reopening while the published text
stayed unchanged. The original text was restored and published. Saving and
reopening a 2027 draft left 2026 emphasized and 2027 unlinked. Publishing
2027 updated both navigation bars, moved the range and emphasis, preserved
Featured years and the 2013 underline, and left 2028 unlinked. The authored
Index HTML stayed identical. Both bars passed for every test year, including
1933, 1934 and 1939. Browser checks passed at 390 and 1366 pixels.

The delivery token only permitted primary reads. The isolated Astro builds
combined published sandbox Year records from the management API with primary
delivery data for the Index, Articles and matching pilot media. No permission
changes were made. The temporary sandbox was removed after verification.

## Local checks

Use Node.js 22.23.4 or newer and pnpm 10 from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm test
```

The Year page tests capture the migration's CMA requests locally and run Astro
against simulated CDA responses in a temporary directory. They need no tokens.
They verify the schema payload, published-only requests, generated files,
links, typography assets and absence of credentials. Live checks confirm that DatoCMS accepts the schema and enforces uniqueness.

### Inspect the schema without changing it

Use `.env.local` for local secrets. See [the variable names](../.env.example).
The default CLI profile uses `DATOCMS_CMA_READ_TOKEN`.

```sh
pnpm exec datocms schema:inspect --profile=default
pnpm exec datocms migrations:run --source=main --dry-run --profile=default
```

The dry run discovers the [migration](../schema/1798584759_createYearPage.js)
and simulates the fork. It skips the migration body. The separate `schema`
profile uses `DATOCMS_CMA_SCHEMA_TOKEN`. Confirm the project, environment,
permissions and Free plan allowances before applying the migration. Get
explicit approval before modifying the primary schema, inviting anyone or
publishing content.

The CLI creates a hidden tracking model and one `schema_migration` record per
migration. Allow for those records in the Free plan budget. The live archive dry run counts these records toward the plan and checks
their versions without requiring a source page mapping.

### Build after publication

```sh
pnpm build
pnpm preview
```

Only `DATOCMS_CDA_PUBLISHED_TOKEN` is needed for the build. Give it published
CDA access without preview or management access. The build reads the primary
environment once and stops on query errors, missing content, duplicate paths
or an empty published collection. The preview serves static files from
`site/dist/`. Open `/history/` on the preview server, then follow a year link
such as `/history/years/1944.html`. Run the build again after publishing.
Neither command deploys anything. Stop the local server with
`pnpm exec astro preview stop --root site`.

## Edit a Year page

The [English editor labels migration](../schema/1798670532_englishEditorLabels.js)
ran on the primary environment. The project owner confirmed that the invited
collaborator edited a Year page, saved and reopened the draft, and published
it using the English controls.

Write new archive content in Swedish and preserve existing passages in
their original language.

1. Open **Year page** and create a page. Enter a four-digit year in **Year**.
   It becomes the heading and part of the URL. If the year already exists,
   open the existing page instead.
2. Select **Featured year** to keep the year highlighted in the index as
   newer years appear.
3. In **Body**, arrange dated and undated paragraphs in reading order.
   Type dates directly into the text.
4. Save a draft and reopen it to check the text. Both **Year** and **Body**
   are required to save.
5. Publish when ready. Later draft edits leave the last published version
   visible until you publish again.

## Live verification on 2026-12-29 (UTC)

The migration ran on Euro Tongil History (241823), primary environment
`main`. A second dry run found no pending migrations. The API rejected a
duplicate 2027 draft with `VALIDATION_UNIQUE` on the year field.

Using the management API, we saved and reopened a temporary Year page
with dated and undated paragraphs. The published-only build excluded the
initial draft. After publication it generated `/history/years/2027.html`.
Reordering the paragraphs and changing the wording in a draft left the
generated HTML byte-identical. Republishing showed both changes. We
unpublished and removed the temporary page. No GitHub Pages deployment ran.

A local sample using the first paragraph of 1944 matched the archive's
navigation, heading, typography and paragraph layout at 390 and 1440 pixels.
The public 1944 HTML matched the repository file byte for byte.

After cleanup the live inventory had one migration record and zero uploads.
Including that record, the full archive projection was 109 of 300 records
and 84.46 of 200 MB. The project's daily counters reported 77,435 bytes of
API traffic and zero asset traffic at the time of the check. These counters
can lag and do not measure other projects on the account.

DatoCMS listed one active collaborator assigned to Editor. The role grants
all record and upload actions on `main` for any creator with no exclusions.
The Year page model has no approval workflow. This allows the collaborator
to save and publish independently. The publish cycle above used the schema
profile. The project owner separately confirmed that the collaborator
could save, reopen and publish a Year page in the DatoCMS editor.

## Repeat the acceptance checks

- Confirm the Year page model in Euro Tongil History (241823). The field
  `year` is a four-digit string because the DatoCMS integer field lacks a
  uniqueness validator. Draft mode is on and invalid draft saves are off.
  Check that a second record for the same year is rejected.
- Use the invited collaborator account to create, arrange, save and reopen
  dated and undated prose. Verify that a draft-only year has no generated
  file. With no other published years the build should stop.
- After approval, publish, build and check the page. Save an edit as a draft
  and rebuild. Verify the previous text remains. Publish the edit with
  approval and check that the next build contains it.
- Compare both navigation bars, typography, wrapping, background and spacing
  against the original at desktop and mobile widths. Verify the public
  archive is unchanged.
- Check actual records, collaborators, models, storage and bandwidth against
  the project's Free plan allowances, including the build requests.

## Inline color in the 1944 pilot

Select a word in **Body** and choose **Red**, **Green**, **Blue**,
**Magenta**, **Leaf green**, **Purple** or **Wine red** from the toolbar.
Hover over a button to see its name.

- To remove a color, select the word and click the active color.
- To change colors, remove the old color before choosing another.
  The buttons work independently. Follow the same steps for text size.
- Choose **Left**, **Center** or **Justify** for a paragraph or heading.

### Check formatting as an editor

1. Open 1944 and select only **Gil** in **Seon Gil Choi**. Choose **Red**.
   Save and reopen the draft. Check that the entire name is still bold
   and that the surrounding words and comma are unchanged.
2. Run `pnpm build` and verify that the draft is absent from the test site.
   Publish in DatoCMS, rebuild and open `/history/years/1944.html`
   using `pnpm preview`.
3. Repeat with **tortyr** in the link in the last paragraph. Leave the
   exclamation mark outside the selection. Follow the link and check that
   the original destination opens in a new tab.
4. Change the color, then remove it from both words. Save, reopen, publish
   and rebuild after each change. Verify that the original formatting returns.

## Reproduce the 1944 pilot

The [editor migration](../schema/1798584760_textFormatting.js) installs
[Custom Text Styles 2.0.0](https://www.datocms.com/plugins/i/datocms-plugin-custom-text-styles)
and configures the seven foreground marks, four sizes and three alignments.
The approved pilot uses two-step recoloring. The plugin cannot enforce
exclusive marks. If multiple colors remain, Astro uses the last stored color.

The project owner confirmed that the collaborator completed the 1944 checks
with the Editor role. They colored individual words in bold text and in a
link, saved and reopened drafts, published, followed the link, changed and
cleared the colors, and restored the original formatting.

`node migration/1944.js --dry-run` prints the intended record without CMS
access. For an isolated fixture, pipe HTML containing a main element to
`node migration/1944.js --sample`. With approval, `node migration/1944.js --write`
uses the schema token to create and reopen a draft on project 241823, main.
It skips an existing year and never publishes. This importer covers the prose
pilot only. Repeatable updates and media import belong to the wider migration.

The pilot is already published in DatoCMS. No GitHub Pages deployment ran.
For subsequent inventory checks use
`pnpm migrate --dry-run --live --snapshot .migration/snapshot.json`.
The local snapshot maps years/1944.html to the imported record and version.
Keep it when reconciling later edits. Run `pnpm build` after publication.

## Images and documents

- Add an **Image** in **Body** on its own line or within a paragraph.
  Choose **Original** and open the file metadata. Enter alternative text
  and use **Title** for the caption. Leave **Legacy thumbnail** empty
  for new photos.
- Enter the width in pixels, choose an alignment and select **Show border**
  if needed. Choose **No link**, **Enlarge** or **External link**.
  For an external link, enter the full HTTPS or HTTP URL. With **Enlarge**,
  the image is at most 320 pixels wide if you leave the width blank.
- Add a **Document** within a paragraph. Choose the file and enter the link
  text in **Title**. If the title is empty, the filename appears instead.
- Save, reopen and publish. After the next build, check the caption and
  alignment, verify that the image opens the intended page or original
  file, and open the downloaded document.

## 1974 media pilot

Run `node migration/1974.js --dry-run` to see the image paths alongside
the source hashes. Add `--snapshot .migration/snapshot.json` to resolve
them to file fields for the Image blocks. Both modes are read-only.
The pilot upload used the repository path as
`default_field_metadata.custom_data.sv.archivePath`. Preserve this metadata
when replacing a file. New uploads without it use their ID and format.
The build fetches published media and generates smaller previews locally.
During migration it fills missing files from the repository for direct
bookmarks, including documents outside the pilot.

The media migration ran on project 241823, main. The management API pilot
published 1974 with 24 image files and a temporary link to 6princip.pdf.
At 390 and 1440 pixels all 11 thumbnail links matched their originals,
the 524-pixel image shrank to 354 pixels on mobile, and the browser made
no external requests. The downloaded PDF matched the original byte for byte.
The temporary link was removed and the historical page republished.
The project owner confirmed that the collaborator completed the image
and document checks with the Editor role, including independent publication.
