import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { descendants } from "../references.js";
import { convert } from "./year.js";

// Model the published response locally, keeping partial articles out of the CMS.
export async function previewArticle(article) {
  const value = structuredClone(article.body);
  const inlineBlocks = [];
  for (const node of descendants(value.document)) {
    if (node.type !== "inlineBlock") continue;
    const { bookmark, original, framed, display_width, alt, destination } =
      node.item;
    const id = article.filename + "-" + inlineBlocks.length;
    node.item = id;
    if (bookmark) {
      inlineBlocks.push({ __typename: "SectionBlockRecord", id, bookmark });
      continue;
    }
    if (!/^\.\.\/assets\/images\/[\w.-]+\.jpg$/i.test(original))
      throw new Error("Unexpected pilot image " + original);
    const path = original.slice(3);
    const { width, height } = await sharp(path).metadata();
    inlineBlocks.push({
      __typename: "PictureBlockRecord",
      id,
      framed,
      displayWidth: display_width,
      destination,
      original: {
        id,
        url: "https://www.datocms-assets.com/" + path,
        width,
        height,
        alt,
        customData: { archivePath: path },
      },
    });
  }
  return { ...article, body: { value, inlineBlocks } };
}

export async function buildPreview(articles) {
  const allArticlePages = await Promise.all(articles.map(previewArticle));
  const year = convert(readFileSync("years/1944.html", "utf8"), "1944");
  const allYearPages = [{ ...year, body: { value: year.body } }];
  const images = new Map();
  for (const article of allArticlePages) {
    for (const { original } of article.body.inlineBlocks) {
      if (original) images.set(original.url, original.customData.archivePath);
    }
  }
  process.env.ARCHIVE_ARTICLES = "1";
  process.env.DATOCMS_CDA_PUBLISHED_TOKEN = "local-preview";
  delete process.env.DATOCMS_CMA_SCHEMA_TOKEN;
  delete process.env.DATOCMS_CMA_READ_TOKEN;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "https://graphql.datocms.com/")
      return Response.json({ data: { allYearPages, allArticlePages } });
    if (images.has(url)) return new Response(readFileSync(images.get(url)));
    throw new Error("Unexpected preview request");
  };
  const { build } = await import("astro");
  await build({
    root: "./site",
    outDir: resolve(".migration/article-preview"),
  });
}
