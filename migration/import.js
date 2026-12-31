import { buildBlockRecord } from "@datocms/cma-client-node";
import { randomUUID, createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { descendants } from "../references.js";
import { version } from "./live.js";
import { inventory } from "./inventory.js";
import { report } from "./report.js";
import { convert } from "./year.js";

function entityId(previous) {
  // DatoCMS accepts only URL-safe Base64 UUIDv4 identities.
  if (
    previous &&
    /^.{12}4...[89ab]/.test(Buffer.from(previous, "base64url").toString("hex"))
  )
    return previous;
  return Buffer.from(randomUUID().replaceAll("-", ""), "hex").toString(
    "base64url",
  );
}

function verifiedBytes(source) {
  const html = readFileSync(source.path);
  if (createHash("sha256").update(html).digest("hex") !== source.sha256)
    throw Error("Source changed during inventory");
  return html;
}

function prepare(source) {
  const year = source.path.slice(6, 10);
  const page = convert(verifiedBytes(source).toString(), year);
  const paths = new Set();
  function resolve(raw) {
    const ref = source.references.find(
      (r) => r.raw === raw && r.targetKind === "image",
    );
    if (!ref) throw Error("Missing image " + raw);
    paths.add(ref.path);
    return ref.path;
  }
  for (const node of descendants(page.body.document)) {
    if (node.type === "block") throw Error("Unsupported pilot layout");
    if (node.type !== "inlineBlock") continue;
    const picture = node.item;
    picture.original = resolve(picture.original);
    if (picture.thumbnail) picture.thumbnail = resolve(picture.thumbnail);
  }
  return { ...source, page, paths };
}

function bindPictures(page, snapshot, type) {
  for (const node of descendants(page.body.document)) {
    if (node.type !== "inlineBlock") continue;
    const { original, thumbnail, alt, ...props } = node.item;
    node.item = buildBlockRecord({
      item_type: { type: "item_type", id: type },
      alignment: "left",
      ...props,
      original: { upload_id: snapshot[original].id, alt },
      thumbnail: thumbnail ? { upload_id: snapshot[thumbnail].id } : null,
    });
  }
}

function unchangedUpload(upload, path, pending) {
  const metadata = upload.default_field_metadata;
  const data = metadata.custom_data?.sv;
  return (
    upload.md5 === pending.md5 &&
    data?.archivePath === path &&
    data.archiveSha256 === pending.sha256 &&
    Object.keys(data).length === 2 &&
    !upload.tags?.length &&
    !upload.copyright &&
    !upload.author &&
    !metadata.title?.sv &&
    !metadata.alt?.sv &&
    !metadata.focal_point &&
    metadata.poster_time == null
  );
}

function checkpoint(file, snapshot) {
  writeFileSync(file + ".tmp", JSON.stringify(snapshot, null, 2), {
    flush: true,
  });
  renameSync(file + ".tmp", file);
}

function mapping(item, sha256) {
  return {
    id: item.id,
    importedSha256: sha256,
    importedVersion: version(item),
    currentVersion: version(item),
  };
}

function uploadMapping(item, sha256, saved) {
  const next = mapping(item, sha256);
  if (!saved?.id) return next;
  const { pending, previous = [], ...old } = saved;
  next.previous = [old, ...previous.filter((entry) => entry.id !== item.id)];
  return next;
}

// Nested reads add block IDs, defaults and file metadata to the write payload.
function bodyHash(body) {
  const copy = structuredClone(body);
  for (const node of descendants(copy.document)) {
    if (node.type !== "inlineBlock") continue;
    const attrs = node.item?.attributes;
    if (!attrs?.original) return null;
    const file = (value) =>
      value
        ? {
            alt: null,
            title: null,
            custom_data: {},
            focal_point: null,
            poster_time: null,
            ...value,
          }
        : null;
    node.item = {
      type: node.item.relationships.item_type.data.id,
      ...attrs,
      original: file(attrs.original),
      thumbnail: file(attrs.thumbnail),
      external_url: attrs.external_url || null,
    };
  }
  return createHash("sha256")
    .update(
      JSON.stringify(copy, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
            )
          : v,
      ),
    )
    .digest("hex");
}

export async function importYears({ client, file, write = false }) {
  if ((await client.site.find()).id !== "241823")
    throw Error("Unexpected DatoCMS project");
  const types = Object.fromEntries(
    (await client.itemTypes.list()).map((t) => [t.api_key, t.id]),
  );
  if (!types.year_page || !types.picture_block)
    throw Error("Missing pilot models");
  const archive = inventory();
  const pages = archive.pages
    .filter((p) => ["years/1944.html", "years/1974.html"].includes(p.path))
    .map(prepare);
  if (pages.length !== 2) throw Error("Missing pilot pages");
  const uploads = archive.uploads.filter((u) =>
    pages.some((p) => p.paths.has(u.path)),
  );
  const snapshot = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : {};
  const media = await Array.fromAsync(client.uploads.listPagedIterator());
  const records = await Array.fromAsync(
    client.items.listPagedIterator({
      filter: { type: types.year_page },
      version: "current",
      nested: true,
    }),
  );
  if (!snapshot || Array.isArray(snapshot) || typeof snapshot !== "object")
    throw Error("Invalid snapshot");
  const changes = { creates: [], updates: [], skips: [], conflicts: [] };
  const replaced = new Set();
  function conflict(path, current, saved) {
    changes.conflicts.push({
      path,
      id: current.id,
      importedVersion: saved?.importedVersion ?? "unknown",
      currentVersion: version(current),
    });
  }
  function save(path, entry) {
    snapshot[path] = entry;
    if (write) checkpoint(file, snapshot);
  }
  await importUploads();
  await importPages();

  async function importUploads() {
    for (const { path, sha256 } of uploads) {
      let saved = snapshot[path];
      const matches = media.filter(
        (u) => u.default_field_metadata.custom_data?.sv?.archivePath === path,
      );
      let current = saved?.id
        ? media.find((u) => u.id === saved.id)
        : matches[0];
      if (saved?.id && !current) throw Error("Missing CMS mapping for " + path);
      if (saved?.id && version(current) !== saved.importedVersion) {
        conflict(path, current, saved);
        continue;
      }
      const pending = saved?.pending;
      const candidate = pending && media.find((u) => u.id === pending.id);
      if (candidate) {
        if (!unchangedUpload(candidate, path, pending)) {
          conflict(path, candidate, saved);
          continue;
        }
        current = candidate;
        saved = uploadMapping(current, pending.sha256, saved);
        save(path, saved);
      }
      if (current && !saved?.id) {
        conflict(path, current, saved);
        continue;
      }
      if (current && saved.importedSha256 === sha256) {
        changes.skips.push({ path, id: current.id });
        continue;
      }
      const prior = saved?.previous?.find(
        (entry) => entry.importedSha256 === sha256,
      );
      if (prior) {
        const existing = media.find((u) => u.id === prior.id);
        if (!existing) throw Error("Missing retained upload for " + path);
        if (version(existing) !== prior.importedVersion) {
          conflict(path, existing, prior);
          continue;
        }
        changes.updates.push({ path, id: current.id });
        replaced.add(path);
        save(path, uploadMapping(existing, sha256, saved));
        continue;
      }
      if (current && write) {
        const latest = await client.uploads.find(current.id);
        if (version(latest) !== saved.importedVersion) {
          conflict(path, latest, saved);
          continue;
        }
      }
      if (current) {
        changes.updates.push({ path, id: current.id });
        replaced.add(path);
      } else changes.creates.push(path);
      if (!write) continue;

      // Uploads have no optimistic lock. Keep the published file intact and
      // switch the draft's references using the record version guard below.
      const bytes = verifiedBytes({ path, sha256 });
      const id = entityId(pending?.sha256 === sha256 ? pending.id : undefined);
      const md5 = createHash("md5").update(bytes).digest("hex");
      save(path, { ...saved, pending: { id, sha256, md5 } });
      const item = await client.uploads.createFromLocalFile({
        id,
        localPath: path,
        default_field_metadata: {
          custom_data: { sv: { archivePath: path, archiveSha256: sha256 } },
        },
      });
      if (item.md5 !== md5) throw Error("Changed upload: " + path);
      save(path, uploadMapping(item, sha256, saved));
    }
  }

  async function importPages() {
    for (const { path, sha256, page, paths } of pages) {
      let saved = snapshot[path];
      const idToRecover = saved?.id ?? saved?.pending?.id;
      const current =
        records.find((r) => r.id === idToRecover) ??
        records.find((r) => r.year === page.year);
      if (saved?.id && current?.id !== saved.id)
        throw Error("Missing CMS mapping for " + path);
      const pending = saved?.pending;
      if (
        pending &&
        current &&
        current.id === pending.id &&
        current.year === page.year &&
        current.featured === pending.featured &&
        version(current) !== saved.importedVersion &&
        bodyHash(current.body) === pending.bodyHash
      ) {
        saved = mapping(current, pending.sha256);
        save(path, saved);
      }
      if (current && version(current) !== saved?.importedVersion) {
        conflict(path, current, saved);
        continue;
      }
      const blocked = changes.conflicts.find((c) => paths.has(c.path));
      if (blocked) {
        changes.conflicts.push({ ...blocked, path, dependency: blocked.path });
        continue;
      }
      if (current) {
        const linked = new Set();
        for (const node of descendants(current.body.document)) {
          if (node.type !== "inlineBlock") continue;
          const { original, thumbnail } = node.item.attributes;
          linked.add(original?.upload_id);
          linked.add(thumbnail?.upload_id);
        }
        if (
          saved.importedSha256 === sha256 &&
          [...paths].every(
            (key) => !replaced.has(key) && linked.has(snapshot[key]?.id),
          )
        ) {
          changes.skips.push({ path, id: current.id });
          continue;
        }
        changes.updates.push({ path, id: current.id });
      } else changes.creates.push(path);
      if (!write) continue;
      if (paths.size) {
        const latest = await Array.fromAsync(
          client.uploads.listPagedIterator(),
        );
        for (const key of paths) {
          const entry = snapshot[key];
          const upload = latest.find((u) => u.id === entry.id);
          if (!upload) throw Error("Missing CMS mapping for " + key);
          if (version(upload) === entry.importedVersion) continue;
          changes.skips = changes.skips.filter((skip) => skip.path !== key);
          conflict(key, upload, entry);
        }
        const changed = changes.conflicts.find((c) => paths.has(c.path));
        if (changed) {
          if (current) changes.updates.pop();
          else changes.creates.pop();
          changes.conflicts.push({
            ...changed,
            path,
            dependency: changed.path,
          });
          continue;
        }
      }
      bindPictures(page, snapshot, types.picture_block);
      const id = current?.id ?? entityId(pending?.id);
      save(path, {
        ...saved,
        pending: {
          id,
          sha256,
          featured: current?.featured ?? page.featured,
          bodyHash: bodyHash(page.body),
        },
      });
      try {
        const item = current
          ? await client.items.update(id, {
              body: page.body,
              meta: { current_version: saved.importedVersion },
            })
          : await client.items.create({
              ...page,
              id,
              item_type: { id: types.year_page, type: "item_type" },
            });
        save(path, mapping(item, sha256));
      } catch (error) {
        if (!current || !error.findError?.("STALE_ITEM_VERSION")) throw error;
        save(path, saved);
        const latest = await client.items.find(id, { version: "current" });
        changes.updates.pop();
        conflict(path, latest, saved);
      }
    }
  }
  return {
    ...report(archive),
    scope: "Year pilot",
    mode: write ? "write" : "dry-run",
    destination: "History (241823), main",
    changes,
  };
}
