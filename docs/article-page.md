# Article page pilot

Use one **Article page** for each chapter or reading. Keep the **Filename**
unchanged, including the .html extension. The **Title** appears in the browser
tab. Set **Language** to the main language and preserve mixed-language passages
in **Body**. Keep the original headings in the body.

Insert a **Section bookmark** at the start of a passage. For example, enter
`I52` and link to `./6t7.html#I52` from the contents. Each bookmark must be
unique within its page. To revise a heading, leave the bookmark in place.

## Local verification

Run `node migration/articles.js --dry-run` to inspect the six chapter 7
contents entries and the opening of chapter 7 through the first separator.
The output includes the two proposed records and unresolved links. It uses
local image paths and embedded block values pending CMS mapping. These
excerpts must never replace complete articles.

Run `node migration/articles.js --build` for a credential-free Astro build
in `.migration/article-preview/`. It serves the original Blake image and
uses local records for the two excerpts and 1944. Serve that directory at
`/history/` and start at `/history/pages/6tindex.html`. The build stops if
the Article collection is enabled but empty, or if an Article link points
to a missing Article or section. Filename validation enforces format and
uniqueness. Editors can still change filenames, so check existing bookmarks
before publishing.

Run `node --test test/article.test.js` to build the excerpts with a simulated
published API response. The test follows the link to I52, changes the heading,
rebuilds and checks the contents and a Year page for unintended changes.
Run `pnpm migrate --dry-run` for the whole archive's reference report.

## CMS verification

The [migration](../schema/1798670533_articlePage.js) ran on Euro Tongil
History (241823), primary environment `main`. A second migration dry run
found no pending scripts. DatoCMS contains published **excerpts** at
`6tindex.html` and `6t7.html`, with ten bookmarks and the Blake image.
Run `ARCHIVE_ARTICLES=1 pnpm build` to include them in the isolated build.

The management API pilot removed the space before the question mark in the
I52 heading. Saving and reopening the draft left all five published HTML
files byte-identical. After publication all six contents links resolved
uniquely, I52 reached the edited heading and only chapter 7 changed.
Restoring and republishing the original wording reproduced every original
HTML checksum. Both Year page versions stayed unchanged. GitHub Pages
continues to serve the original archive.

The local migration snapshot tracks the excerpts by their converted content
hashes. The full archive dry run therefore plans two Article updates. Review
those before importing complete pages. The pre-existing 1944 edit remains
protected.

## Collaborator check

One collaborator has the Editor role with edit and publish permissions on
all models in `main`. An independent Article page check is still pending.
As that editor, open **MESSIAS ÅTERKOMST**, change the I52 heading without
changing the bookmark, save, reopen and publish. Follow the contents link
in a fresh build. Restore and republish the original wording afterward.
