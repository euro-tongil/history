import { mediaBlocks } from "./illustrations.js";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

function assetPath(file) {
  const path =
    file.customData?.archivePath ?? `assets/uploads/${file.id}.${file.format}`;
  if (!/^assets\/(images|docs|uploads)\/[^/\\\0]+\.[a-z0-9]+$/i.test(path))
    throw new Error("Invalid media path");
  return path.split("/").map(encodeURIComponent).join("/");
}

async function retrieve(file, path) {
  const cache = process.env.ARCHIVE_MEDIA_CACHE;
  // DatoCMS supplies the MD5 of the original upload, independent of its URL.
  const valid = (bytes) =>
    createHash("md5").update(bytes).digest("hex") === file.md5;
  const cached =
    cache && /^[a-f0-9]{32}$/.test(file.md5) && join(cache, file.md5);
  if (cached) {
    const bytes = await readFile(cached).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
    if (bytes && valid(bytes)) {
      return { bytes, reused: true };
    }
  }
  const response = await fetch(file.url, { redirect: "error" });
  if (!response.ok) throw new Error("Cannot download " + path);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || (file.md5 && !valid(bytes)))
    throw new Error("Invalid download for " + path);
  if (cached) {
    await mkdir(cache, { recursive: true });
    await writeFile(cached, bytes);
  }
  return { bytes, reused: false };
}

export async function publishMedia(pages, output, base) {
  const files = new Map();
  let reused = 0;
  let transferred = 0;
  async function store(path, bytes) {
    const target = new URL(path, output);
    await mkdir(new URL(".", target), { recursive: true });
    await writeFile(target, bytes);
    return base + path;
  }
  async function download(file) {
    const path = assetPath(file);
    const existing = files.get(path);
    if (existing) {
      if (existing !== file.id)
        throw new Error("Conflicting uploads for " + path);
      return base + path;
    }
    if (new URL(file.url).origin !== "https://www.datocms-assets.com")
      throw new Error("Invalid upload host");
    files.set(path, file.id);
    const result = await retrieve(file, path);
    if (result.reused) reused++;
    else transferred += result.bytes.length;
    return store(path, result.bytes);
  }
  for (const { year, filename, body } of pages) {
    for (const block of mediaBlocks(body)) {
      if (block.__typename === "SectionBlockRecord") continue;
      if (block.__typename === "DocumentBlockRecord") {
        block.href = await download(block.attachment);
        continue;
      }
      const { original, thumbnail, destination, externalUrl } = block;
      const full = await download(original);
      if (destination === "external") {
        if (
          URL.canParse(externalUrl) &&
          ["https:", "http:"].includes(new URL(externalUrl).protocol)
        ) {
          block.href = externalUrl;
        } else {
          console.warn(
            "Missing or invalid external link for picture " +
              block.id +
              ", page " +
              (year ?? filename) +
              ". Rendering without a link.",
          );
        }
      } else if (destination === "enlarge") block.href = full;
      const display = thumbnail ?? original;
      const width =
        block.displayWidth ??
        (block.href === full ? Math.min(display.width, 320) : display.width);
      block.width = width;
      block.height = Math.round((display.height * width) / display.width);
      block.src = thumbnail ? await download(thumbnail) : full;
      if (!thumbnail && width < original.width) {
        const path = `assets/thumbnails/${encodeURIComponent(original.id)}-${width}.webp`;
        const { data, info } = await sharp(
          fileURLToPath(new URL(assetPath(original), output)),
        )
          .autoOrient()
          .resize(width)
          .webp()
          .toBuffer({ resolveWithObject: true });
        block.height = info.height;
        block.src = await store(path, data);
      }
    }
  }
  console.log(
    `Archive media: ${transferred} bytes downloaded, ${reused} paths reused`,
  );
}
