import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { descendants } from "../references.js";
import { convert } from "./year.js";

async function image(src, alt = null) {
  if (!/^\.\.\/assets\/images\/[\w.-]+\.(jpg|gif)$/i.test(src))
    throw new Error("Unexpected pilot image " + src);
  const path = src.slice(3);
  const { width, height } = await sharp(path).metadata();
  return {
    id: path.split("/").at(-1),
    url: "https://www.datocms-assets.com/" + path,
    width,
    height,
    alt,
    customData: { archivePath: path },
  };
}

async function picture(item, id) {
  return {
    __typename: "PictureBlockRecord",
    id,
    framed: item.framed,
    alignment: item.alignment,
    displayWidth: item.display_width,
    destination: item.destination,
    original: await image(item.original, item.alt),
    thumbnail: item.thumbnail ? await image(item.thumbnail) : null,
  };
}

const types = {
  gallery_block: "GalleryBlockRecord",
  image_with_text_block: "ImageWithTextBlockRecord",
  banner_block: "BannerBlockRecord",
};

// Model the published response locally, keeping partial articles out of the CMS.
export async function previewArticle(article) {
  const value = structuredClone(article.body);
  const inlineBlocks = [],
    blocks = [];
  for (const node of descendants(value.document)) {
    if (node.type !== "inlineBlock" && node.type !== "block") continue;
    const item = node.item;
    const id =
      (article.filename ?? article.year) +
      "-" +
      (inlineBlocks.length + blocks.length);
    node.item = id;
    const target = node.type === "block" ? blocks : inlineBlocks;
    if (item.bookmark)
      target.push({
        __typename: "SectionBlockRecord",
        id,
        bookmark: item.bookmark,
      });
    else if (item.model)
      target.push({
        __typename: types[item.model],
        id,
        pictures: await Promise.all(
          item.pictures.map((p, i) => picture(p, id + "-" + i)),
        ),
        description: item.description ? { value: item.description } : null,
      });
    else target.push(await picture(item, id));
  }
  return { ...article, body: { value, blocks, inlineBlocks } };
}

export async function buildPreview(articles, years = []) {
  const allArticlePages = await Promise.all(articles.map(previewArticle));
  const year = convert(readFileSync("years/1944.html", "utf8"), "1944");
  const allYearPages = await Promise.all([year, ...years].map(previewArticle));
  const images = new Map();
  for (const { body } of [...allArticlePages, ...allYearPages]) {
    for (const block of [...body.blocks, ...body.inlineBlocks]) {
      for (const picture of block.pictures ?? [block])
        for (const file of [picture.original, picture.thumbnail])
          if (file) images.set(file.url, file.customData.archivePath);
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
