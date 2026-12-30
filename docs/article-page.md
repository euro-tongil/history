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

Follow the [schema precautions](year-page.md) before applying
[the migration](../schema/1798670533_articlePage.js). The existing Year-only
build stays available until the schema is ready. After publishing test records
and granting the delivery token read access, run `ARCHIVE_ARTICLES=1 pnpm build`.
Check both Index links and repeat the I52 edit with the Editor role. Verify
that a draft leaves the published heading intact and publication updates
only the intended chapter. Keep production on the original archive.
