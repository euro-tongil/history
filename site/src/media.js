import { fileURLToPath } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

function assetPath(file) {
  const path =
    file.customData?.archivePath ?? `assets/uploads/${file.id}.${file.format}`;
  if (!/^assets\/(images|docs|uploads)\/[^/\\\0]+\.[a-z0-9]+$/i.test(path))
    throw new Error("Invalid media path");
  return path.split("/").map(encodeURIComponent).join("/");
}

export async function publishMedia(pages, output, base) {
  const files = new Map();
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
    const response = await fetch(file.url);
    if (!response.ok) throw new Error("Cannot download " + path);
    files.set(path, file.id);
    return store(path, new Uint8Array(await response.arrayBuffer()));
  }
  for (const { year, filename, body } of pages) {
    for (const block of [
      ...(body.blocks ?? []),
      ...(body.inlineBlocks ?? []),
    ].flatMap((block) => block.pictures ?? [block])) {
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
}
