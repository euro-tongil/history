import { execFileSync } from "node:child_process";
import { previewArticle } from "../migration/article-preview.js";
import { isolatedSite } from "../test-support/astro.js";
import { readFileSync } from "node:fs";

import assert from "node:assert/strict";
import test from "node:test";

test("editors maintain one draftable Index with the Article formatting and bookmark controls", async () => {
  const { default: createIndex } =
    await import("../schema/1798670535_indexPage.js");
  const article = {
    field_type: "structured_text",
    validators: {
      required: {},
      structured_text_inline_blocks: { item_types: ["section", "picture"] },
    },
    appearance: { editor: "structured_text" },
  };
  await createIndex({
    itemTypes: {
      async create(model) {
        assert.equal(model.api_key, "index_page");
        assert.equal(model.singleton, true);
        assert.equal(model.draft_mode_active, true);
        return { id: "index" };
      },
    },
    fields: {
      async find(key) {
        assert.equal(key, "article_page::body");
        return article;
      },
      async create(id, field) {
        assert.equal(id, "index");
        assert.equal(field.api_key, "body");
        assert.deepEqual(field.validators, article.validators);
        assert.deepEqual(field.appearance, article.appearance);
      },
    },
  });
});

test("the authored Index survives publication of a new Year page", async (t) => {
  const { render, read } = await isolatedSite(t);
  const source = JSON.parse(
    execFileSync(process.execPath, ["migration/index.js", "--dry-run"]),
  );
  assert.deepEqual(source.featuredYears, [
    "1920",
    "1935",
    "1954",
    "1960",
    "1992",
    "2003",
    "2006",
    "2013",
  ]);
  const indexPage = await previewArticle(source);
  const body = {
    value: {
      schema: "dast",
      document: {
        type: "root",
        children: [
          { type: "paragraph", children: [{ type: "span", value: "Text" }] },
        ],
      },
    },
  };
  const allYearPages = [{ year: "2026", body }];
  const chapter = await previewArticle({
    filename: "6t6.html",
    title: "Kapitel 6",
    language: "sv",
    body: {
      schema: "dast",
      document: {
        type: "root",
        children: [
          {
            type: "paragraph",
            children: [
              { type: "inlineBlock", item: { bookmark: "I64" } },
              { type: "span", value: "Kapitel 6" },
            ],
          },
        ],
      },
    },
  });
  for (const key of ["ARCHIVE_INDEX", "ARCHIVE_ARTICLES"]) {
    const previous = process.env[key];
    process.env[key] = "1";
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.startsWith("https://www.datocms-assets.com/"))
      return new Response(readFileSync(new URL(url).pathname.slice(1)));
    assert.match(JSON.parse(init.body).query, /indexPage\s*\{/);
    assert.match(JSON.parse(init.body).query, /allArticlePages/);
    return Response.json({
      data: { allYearPages, indexPage, allArticlePages: [chapter] },
    });
  });
  await render();
  const before = await read("index.html");
  assert.match(before, /S.F. betyder Sanna Föräldrar/);
  assert.match(before, /31 mars, 1848/);
  assert.match(before, /id="i1909"/);
  assert.match(before, /Referenser\/Vittnesbörd/);
  const [, path, bookmark] = before.match(
    /href="\.\/(pages\/6t6\.html)#(I64)"/,
  );
  assert.ok((await read(path)).includes(`id="${bookmark}"`));
  assert.match(before, /chart2small.gif/);
  assert.doesNotMatch(before, /nav-bar|1920 - 2026/);
  allYearPages.push({ year: "2027", body });
  await render();
  const after = await read("index.html");
  assert.equal(after.split("</nav>")[1], before.split("</nav>")[1]);
});
