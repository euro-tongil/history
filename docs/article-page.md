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
hashes. The original text pilot planned two Article updates. Review
those before importing complete pages. The pre-existing 1944 edit remains
protected.

## Collaborator check

The project owner confirmed that the collaborator completed the independent
Article page editing and publishing check with the Editor role. A fresh
build from published content resolved all six chapter links uniquely.
I52 reached the original heading, and all five HTML files matched their
pre-edit checksums.

## Illustration pilot (#10)

In an Article or Year **Body**, insert one of these blocks.

- **Image** — for the Swedenborg portrait, insert the image as a standalone
  block, select Center and enable Show border.
- **Image gallery** — drag whole Images into reading order to keep each
  thumbnail with its destination. The 1960 gallery also has a formatted
  Gallery caption beside the photos.
- **Image with text** — choose one image and edit the passage beside it.
  The two name explanations in *Hans liv* use this layout.
- **Banner** — arrange the images above Caption and headings. Edit links
  and heading colors there. Keep the chapter 7 link to `./6t3.html#I20`
  and the Section bookmark at *Jesu kors.* in chapter 3.

Each nested Image has the usual width, alternative text, title and click
settings. When changing a photograph, replace its Legacy thumbnail too or
clear it to generate a new thumbnail from the original.

Run `node migration/articles.js --dry-run --layouts` to inspect the proposed
excerpts. Run `node migration/articles.js --build --layouts` to render them
in the local preview. The pilot includes eight *Principerna* banners,
three *Hans liv* tables, the *Emanuel Swedenborg* portrait and the 1960
gallery. It deliberately omits intervening prose. Never use these excerpts
to overwrite complete pages.

`node --test test/layouts.test.js` compares the text, image paths and links
of all 13 tables in reading order against the isolated build. It also checks
a gallery reorder, a banner heading edit and a missing chapter destination.
In Chromium at 1440 and 390 CSS pixels the seven *Hans liv* thumbnails
stayed in one row, both name illustrations stayed beside their text and the
portrait retained its 250 × 270 image. At 390 pixels the third banner image
wraps to a second line, matching the original. The banner, portrait and
all three *Hans liv* layouts matched their source dimensions at both widths.
The 1960 gallery measured 354 × 61 instead of 354 × 59 at 390 pixels.
The banner preserves the original spacing between names and dates. Check
the alignment at both widths after changing a name or image width.

### Published illustration check

The [illustration migration](../schema/1798670534_illustrations.js) ran
on project 241823, environment `main`. The published excerpts include
`hansliv.html`, `emanuel6.html`, `6t3.html` and the extended `6t7.html`.
The original contents excerpt remains published. The 1960 gallery and
remaining banner variants were verified offline.

Using the management API, we reversed the seven *Hans liv* images and
removed the exclamation mark from the magenta chapter 7 banner heading.
The isolated build with `ARCHIVE_ARTICLES=1 pnpm build` retained all eight
HTML checksums while the edits were drafts. After publication it showed
both edits, the linked thumbnails and the Ladykim, I61 and I20 bookmarks.
Restoring and republishing reproduced the eight original checksums.
The live inventory dry run found 13 records and 49 uploads, five planned
Article updates and the protected 1944 edit. GitHub Pages was unchanged.
