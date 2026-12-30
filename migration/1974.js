import { readFileSync } from "node:fs";
import { convert } from "./year.js";
import { inventory } from "./inventory.js";

const path = "years/1974.html";
const page = convert(readFileSync(path, "utf8"), "1974");
const archive = inventory();
const source = archive.pages.find((p) => p.path === path);
const paths = new Set();
function resolve(raw) {
  const ref = source.references.find(
    (r) => r.raw === raw && r.targetKind === "image",
  );
  if (!ref) throw new Error("Missing image " + raw);
  paths.add(ref.path);
  return ref.path;
}
const pictures = page.body.document.children
  .flatMap((n) => n.children ?? [])
  .filter((n) => n.type === "inlineBlock");
for (const { item } of pictures) {
  item.original = resolve(item.original);
  if (item.thumbnail) item.thumbnail = resolve(item.thumbnail);
}
const uploads = archive.uploads.filter((u) => paths.has(u.path));
const [mode, flag, file] = process.argv.slice(2);
if (
  mode !== "--dry-run" ||
  !(
    process.argv.length === 3 ||
    (process.argv.length === 5 && flag === "--snapshot")
  )
)
  throw new Error("Usage: node migration/1974.js --dry-run [--snapshot FILE]");
if (file) {
  const snapshot = JSON.parse(readFileSync(file === "-" ? 0 : file, "utf8"));
  for (const { path, sha256 } of uploads) {
    const upload = snapshot[path];
    if (!upload?.id || upload.importedSha256 !== sha256)
      throw new Error("Missing or stale mapping for " + path);
  }
  for (const { item } of pictures) {
    item.original = { upload_id: snapshot[item.original].id, alt: item.alt };
    delete item.alt;
    if (item.thumbnail)
      item.thumbnail = { upload_id: snapshot[item.thumbnail].id };
  }
}
console.log(JSON.stringify({ ...page, uploads }));
