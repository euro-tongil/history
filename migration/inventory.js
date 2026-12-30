import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { sep } from "node:path";
import { parse } from "parse5";

const site = new URL("https://euro-tongil.github.io/history/");

function files(directory, pattern) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => [...entry.parentPath.split(sep), entry.name].join("/"))
    .sort();
}

function source(path, kind, data = readFileSync(path)) {
  return {
    path,
    kind,
    bytes: data.length,
    sha256: createHash("sha256").update(data).digest("hex"),
  };
}

function readPage(path, kind) {
  const data = readFileSync(path);
  const anchors = [];
  const references = [];

  function visit(node, enclosingLink) {
    const attrs = Object.fromEntries(
      (node.attrs ?? []).map(({ name, value }) => [name, value]),
    );
    if (attrs.id) anchors.push(attrs.id);
    if (node.tagName === "a" && attrs.name && attrs.name !== attrs.id)
      anchors.push(attrs.name);

    if (attrs.href !== undefined) {
      const link = { kind: "link", raw: attrs.href };
      references.push(link);
      if (node.tagName === "a") enclosingLink = link;
    }
    if (node.tagName === "img" && attrs.src !== undefined) {
      references.push({
        kind: "image",
        raw: attrs.src,
        destination: enclosingLink,
      });
    }
    for (const child of node.childNodes ?? []) visit(child, enclosingLink);
  }

  visit(parse(data.toString("utf8")));
  return { ...source(path, kind, data), anchors, references };
}

function readStylesheet() {
  const path = "styles.css";
  const css = readFileSync(path, "utf8").replace(/\/\*[^]*?\*\//g, "");
  const urls = /url\(\s*(["']?)(.*?)\1\s*\)/gi;
  const references = Array.from(css.matchAll(urls), ([, , raw]) => ({
    kind: "background",
    raw,
  }));
  return { path, references };
}

// Resolve URLs like a browser, then check exact paths in the inventory.
// This also avoids relying on the host filesystem's case sensitivity.
export function resolve(from, raw, targets) {
  try {
    const url = new URL(raw, new URL(from, site));
    if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) {
      return { status: "external" };
    }
    // Three 2016 filenames use a Latin-1 escape for the ö in Malmö.
    const relative = url.pathname.slice(site.pathname.length);
    const path = decodeURIComponent(relative.replaceAll(/%f6/gi, "ö"))
      .normalize("NFC")
      .replace(/(^|\/)$/, "$1index.html");
    const anchor = decodeURIComponent(url.hash.slice(1)) || undefined;
    const target = targets.get(path);
    let status = "ok";
    if (!target) status = "missing-file";
    else if (anchor && target.anchors) {
      const first = target.anchors.indexOf(anchor);
      if (first === -1) status = "missing-anchor";
      else if (first !== target.anchors.lastIndexOf(anchor))
        status = "ambiguous-anchor";
    }
    return { path, anchor, targetKind: target?.kind, status };
  } catch {
    return { status: "invalid-url" };
  }
}

export function inventory() {
  const pages = [
    readPage("index.html", "index"),
    ...files("years", /\.html$/i).map((path) => readPage(path, "year")),
    ...files("pages", /\.html$/i).map((path) => readPage(path, "article")),
  ];
  const uploads = [
    ...files("assets/images", /\.(gif|jpe?g|png|svg|webp|avif)$/i).map((path) =>
      source(path, "image"),
    ),
    ...files("assets/docs", /^[^.]/).map((path) => source(path, "document")),
    source("assets/ffwp2.ico", "favicon"),
  ];
  const stylesheet = readStylesheet();
  const targets = new Map(
    [...pages, ...uploads, stylesheet].map((item) => [item.path, item]),
  );
  for (const { path, references } of [...pages, stylesheet]) {
    for (const ref of references) {
      Object.assign(ref, resolve(path, ref.raw, targets));
      if (ref.kind === "link" && ref.targetKind === "document") {
        ref.kind = "download";
      }
    }
  }
  return { pages, uploads, stylesheet };
}
