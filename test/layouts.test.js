import { parse } from "parse5";
import { readFileSync } from "node:fs";
import { isolatedSite } from "../test-support/astro.js";
import { previewArticle } from "../migration/article-preview.js";
import { publishedPages } from "../site/src/pages.js";

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

function pilot() {
  return JSON.parse(
    execFileSync(process.execPath, [
      "migration/articles.js",
      "--dry-run",
      "--layouts",
    ]),
  );
}

test("the illustration pilot maps all thirteen tables and resolves the chapter 7 caption", () => {
  const { articles, years, unresolved } = pilot();
  assert.deepEqual(unresolved, []);
  const layouts = [...articles, ...years].flatMap((page) =>
    page.body.document.children
      .filter((n) => n.type === "block")
      .map((n) => n.item),
  );
  assert.equal(layouts.length, 13);
  assert.equal(layouts.filter((i) => i.model === "banner_block").length, 8);
  assert.equal(
    layouts.filter((i) => i.model === "image_with_text_block").length,
    2,
  );
  assert.deepEqual(
    layouts
      .filter((i) => i.model === "gallery_block")
      .map((i) => i.pictures.length),
    [7, 7],
  );
  assert.equal(
    layouts.find((i) => i.original?.endsWith("swedenb.jpg")).framed,
    true,
  );
  assert.match(JSON.stringify(years), /Lammets Bröllop!/);
  assert.match(JSON.stringify(articles), /6t3.html#I20/);
});

test("both page editors accept ordered Images and formatted layout text", async () => {
  const { default: migrate } =
    await import("../schema/1798670534_illustrations.js");
  const fields = {};
  await migrate({
    itemTypes: {
      find: async () => ({ id: "picture" }),
      create: async (m) => ({ id: m.api_key }),
    },
    fields: {
      find: async (id) => ({
        id,
        field_type: "structured_text",
        validators: {
          structured_text_blocks: { item_types: ["picture"] },
          structured_text_inline_blocks: { item_types: ["bookmark"] },
        },
        appearance: { editor: "structured_text" },
      }),
      create: async (id, f) => (fields[id + "." + f.api_key] = f),
      update: async (id, f) => (fields[id] = f),
    },
  });
  for (const page of ["year_page", "article_page"]) {
    const v = fields[page + "::body"].validators;
    assert.deepEqual(v.structured_text_inline_blocks.item_types, ["bookmark"]);
    assert.deepEqual(v.structured_text_blocks.item_types, [
      "picture",
      "gallery_block",
      "image_with_text_block",
      "banner_block",
    ]);
  }
  for (const model of [
    "gallery_block",
    "image_with_text_block",
    "banner_block",
  ]) {
    assert.deepEqual(
      fields[model + ".pictures"].validators.rich_text_blocks.item_types,
      ["picture"],
    );
    assert.equal(fields[model + ".description"].field_type, "structured_text");
  }
});

// Compare reader-visible content in order, ignoring markup and spacing.
function layoutContent(html, source) {
  const layouts = [];
  function walk(node, parts) {
    const attr = (name) => node.attrs?.find((a) => a.name === name)?.value;
    if (
      source
        ? node.tagName === "table"
        : node.tagName === "figure" ||
          (node.parentNode?.tagName === "main" &&
            attr("class")?.includes("archive-picture"))
    ) {
      parts = [];
      layouts.push(parts);
    }
    if (parts) {
      const url = attr("href") ?? attr("src");
      if (url) parts.push(url.replace("/history/assets/", "../assets/"));
      if (node.value) parts.push(...node.value.split(/\s+/).filter(Boolean));
    }
    for (const child of node.childNodes ?? []) walk(child, parts);
  }
  walk(parse(html));
  return layouts;
}

test("published layouts preserve destinations and formatting across gallery and banner edits", async (t) => {
  const { articles, years } = pilot();
  const allArticlePages = await Promise.all(articles.map(previewArticle));
  const allYearPages = await Promise.all(years.map(previewArticle));
  const { render, read } = await isolatedSite(t);
  const previous = process.env.ARCHIVE_ARTICLES;
  process.env.ARCHIVE_ARTICLES = "1";
  t.after(() => {
    if (previous === undefined) delete process.env.ARCHIVE_ARTICLES;
    else process.env.ARCHIVE_ARTICLES = previous;
  });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url !== "https://graphql.datocms.com/") return new Response("image");
    assert.match(JSON.parse(init.body).query, /GalleryBlockRecord/);
    return Response.json({ data: { allArticlePages, allYearPages } });
  });
  await render();
  for (const path of [
    ...articles.map((a) => "pages/" + a.filename),
    "years/1960.html",
  ]) {
    assert.deepEqual(
      layoutContent(await read(path), false),
      layoutContent(readFileSync(path, "utf8"), true),
      path,
    );
  }
  const hans = await read("pages/hansliv.html");
  assert.match(
    hans,
    /namn1.gif[^]*namn1tmb.gif[^]*<strong>Moon betyder Sanning[^]*<strong>Myung betyder Ljus[^]*namn2.gif[^]*id="Ladykim"[^]*hjh01.gif[^]*sf005.gif/,
  );
  assert.match(
    await read("years/1960.html"),
    /sf006tmb.jpg[^]*<strong><u>Lammets Bröllop!<\/u><\/strong>/,
  );
  assert.match(
    await read("pages/emanuel6.html"),
    /center framed[^]*swedenb.jpg/,
  );
  assert.match(await read("pages/6t3.html"), /id="I20"[^]*Jesu kors/);
  const chapter = await read("pages/6t7.html");
  assert.match(
    chapter,
    /id="I61"[^]*revmoon.gif[^]*moon_1935.jpg[^]*moon_1935_tmb.jpg[^]*jesus_bvalerius2.gif[^]*href=".\/6t3.html#I20"[^]*text-blue[^]*text-magenta/,
  );
  const gallery = allArticlePages
    .find((a) => a.filename === "hansliv.html")
    .body.blocks.at(-1);
  gallery.pictures.reverse();
  const banner = allArticlePages[1].body.blocks.at(-1);
  const description = banner.description.value.document.children;
  description.find((n) => n.type === "heading").children[0].value =
    "Edited heading";
  const caption = description.find((n) => n.type === "paragraph").children[0];
  caption.value = caption.value.replace("Uppenbarelsen!", "Uppenbarelsen?");
  gallery.pictures[0].original.title = "Edited photo caption";
  await render();
  assert.match(
    await read("pages/hansliv.html"),
    /sf005.gif[^]*sf005tmb.gif[^]*hjh01.gif/,
  );
  assert.match(
    await read("pages/hansliv.html"),
    /sf005tmb.gif[^]*picture-caption">Edited photo caption/,
  );
  assert.match(
    await read("pages/6t7.html"),
    /Uppenbarelsen\?[^]*6t3.html#I20[^]*text-magenta">Edited heading/,
  );
  allArticlePages.splice(
    allArticlePages.findIndex((a) => a.filename === "6t3.html"),
    1,
  );
  await assert.rejects(
    publishedPages("test", fetch, { articles: true }),
    /6t3.html#I20.*missing-file/,
  );
});
