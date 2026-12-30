import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { isolatedSite } from "../test-support/astro.js";
import createArticle from "../schema/1798670533_articlePage.js";

test("editors save one article with a unique filename and independent bookmarks", async () => {
  const models = new Map();
  const fields = {};
  await createArticle({
    itemTypes: {
      async create(model) {
        models.set(model.api_key, model);
        return { id: model.api_key };
      },
    },
    fields: {
      async find() {
        return {
          field_type: "structured_text",
          validators: {
            structured_text_inline_blocks: { item_types: ["picture"] },
          },
          appearance: { editor: "structured_text" },
        };
      },
      async create(id, field) {
        fields[id + "::" + field.api_key] = field;
      },
    },
  });
  assert.equal(models.get("article_page").draft_mode_active, true);
  assert.equal(models.get("section_block").modular_block, true);
  for (const key of ["title", "language", "filename", "body"])
    assert.deepEqual(fields["article_page::" + key].validators.required, {});
  const filename = fields["article_page::filename"].validators;
  assert.deepEqual(filename.unique, {});
  const pattern = new RegExp(filename.format.custom_pattern);
  assert.match("pre-mes2.html", pattern);
  assert.doesNotMatch("../index.html", pattern);
  const body = fields["article_page::body"];
  assert.equal(body.field_type, "structured_text");
  assert.deepEqual(body.validators.structured_text_inline_blocks.item_types, [
    "picture",
    "section_block",
  ]);
});

function pilot() {
  return JSON.parse(
    execFileSync(process.execPath, ["migration/articles.js", "--dry-run"]),
  );
}

test("the text pilot resolves chapter links and keeps bookmarks inside prose", () => {
  const { articles, unresolved } = pilot();
  assert.deepEqual(unresolved, []);
  const [contents, chapter] = articles;
  assert.equal(contents.filename, "6tindex.html");
  assert.equal(chapter.filename, "6t7.html");
  assert.equal(chapter.title, "MESSIAS ÅTERKOMST");
  assert.equal(chapter.language, "sv");
  assert.match(JSON.stringify(contents.body), /\.\/6t7.html#I52/);
  const bookmarks = chapter.body.document.children
    .flatMap((n) => n.children ?? [])
    .map((n) => n.item?.bookmark)
    .filter(Boolean);
  assert.deepEqual(bookmarks, [
    "I51",
    "I52",
    "I53",
    "I54",
    "I55",
    "I57",
    "I58",
    "Matt21",
    "Upp7",
    "I61",
  ]);
});

test("links distinguish repeated names across pages from ambiguous and missing targets", async (t) => {
  const { mkdtemp, mkdir, writeFile, rm } = await import("node:fs/promises");
  const cwd = await mkdtemp(".migration-test-");
  t.after(() => rm(cwd, { recursive: true, force: true }));
  for (const dir of ["pages", "years", "assets/images", "assets/docs"])
    await mkdir(cwd + "/" + dir, { recursive: true });
  for (const path of ["assets/ffwp2.ico", "styles.css"])
    await writeFile(cwd + "/" + path, "");
  await writeFile(
    cwd + "/index.html",
    '<a href="pages/a.html#I1">A</a><a href="pages/b.html#I1">B</a><a href="pages/b.html#I2">C</a>',
  );
  await writeFile(cwd + "/pages/a.html", '<a name="I1"></a>');
  await writeFile(
    cwd + "/pages/b.html",
    '<a id="I1" name="I1"></a><p id="I1">Other</p>',
  );
  const result = JSON.parse(
    execFileSync(
      process.execPath,
      [process.cwd() + "/migration/cli.js", "--dry-run", "--json"],
      { cwd },
    ).toString(),
  );
  assert.deepEqual(
    result.unresolved.map((r) => [r.raw, r.status]),
    [
      ["pages/b.html#I1", "ambiguous-anchor"],
      ["pages/b.html#I2", "missing-anchor"],
    ],
  );
});

// Simulate the CDA's split between DAST references and published inline records.
function published(article) {
  const inlineBlocks = [];
  for (const node of article.body.document.children.flatMap(
    (n) => n.children ?? [],
  )) {
    if (node.type !== "inlineBlock") continue;
    const { bookmark, original } = node.item;
    const id = String(inlineBlocks.length + 1);
    node.item = id;
    inlineBlocks.push(
      bookmark
        ? { __typename: "SectionBlockRecord", id, bookmark }
        : {
            __typename: "PictureBlockRecord",
            id,
            destination: "none",
            original: {
              id: "blake",
              url: "https://www.datocms-assets.com/blake.jpg",
              width: 800,
              height: 555,
              customData: { archivePath: original.slice(3) },
            },
          },
    );
  }
  return { ...article, body: { value: article.body, inlineBlocks } };
}

test("a Principerna bookmark follows a republished heading without changing other pages", async (t) => {
  const { read, render } = await isolatedSite(t);
  const previous = process.env.ARCHIVE_ARTICLES;
  process.env.ARCHIVE_ARTICLES = "1";
  t.after(() => {
    if (previous === undefined) delete process.env.ARCHIVE_ARTICLES;
    else process.env.ARCHIVE_ARTICLES = previous;
  });
  const allArticlePages = pilot().articles.map(published);
  const allYearPages = [{ year: "1944", body: allArticlePages[0].body }];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "https://www.datocms-assets.com/blake.jpg")
      return new Response("picture");
    assert.match(JSON.parse(init.body).query, /allArticlePages/);
    return Response.json({ data: { allYearPages, allArticlePages } });
  });
  await render();
  const contents = await read("pages/6tindex.html");
  const year = await read("years/1944.html");
  const href = contents.match(/href="([^"]+#I52)"/)[1];
  const link = new URL(href, "https://example.org/history/pages/6tindex.html");
  assert.equal(link.pathname, "/history/pages/6t7.html");
  const chapter = () => read(link.pathname.slice("/history/".length));
  const before = await chapter();
  assert.match(before, /<title>MESSIAS ÅTERKOMST<\/title>/);
  assert.equal(before.match(/href="\.\.\/index.html"/g).length, 2);
  assert.match(
    before,
    /href="http:\/\/www.euro-tongil.org\/swedish\/english\/echung.htm"/,
  );
  assert.match(before, /id="I52"><\/span><\/p>\s*<h2>Hur kommer Kristus/);
  const heading = allArticlePages[1].body.value.document.children.find(
    (n) => n.level === 2,
  );
  heading.children[0].value = "En ny rubrik";
  await render();
  assert.match(
    await chapter(),
    /id="I52"><\/span><\/p>\s*<h2>En ny rubrik<\/h2>/,
  );
  assert.equal(await read("pages/6tindex.html"), contents);
  assert.equal(await read("years/1944.html"), year);
});

test("publication rejects duplicate article paths and ambiguous bookmarks within one page", async () => {
  const { publishedPages } = await import("../site/src/years.js");
  const [contents, chapter] = pilot().articles.map(published);
  const query = (...allArticlePages) =>
    publishedPages(
      "offline",
      async () =>
        Response.json({
          data: {
            allArticlePages,
            allYearPages: [{ year: "1944", body: contents.body }],
          },
        }),
      true,
    );
  await assert.rejects(query(chapter, chapter), /duplicate article/);
  await assert.rejects(
    query({ ...chapter, filename: "../index.html" }),
    /Invalid/,
  );
  const marker = {
    __typename: "SectionBlockRecord",
    id: "other",
    bookmark: "I52",
  };
  contents.body.inlineBlocks.push(marker);
  await query(contents, chapter);
  chapter.body.inlineBlocks.push(marker);
  await assert.rejects(query(chapter), /ambiguous bookmark.*6t7.html.*I52/);
});
