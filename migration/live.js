import { ApiError, buildClient, TimeoutError } from "@datocms/cma-client-node";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual, parseEnv } from "node:util";
import { inventory } from "./inventory.js";
import { report } from "./report.js";

function readToken() {
  const name = "DATOCMS_CMA_READ_TOKEN";
  if (process.env[name]) return process.env[name];
  const file = readFileSync(".env.local", "utf8");
  const token = parseEnv(file)[name];
  if (!token) throw new Error(`Missing ${name} in .env.local`);
  return token;
}

export function readOnlyClient(apiToken, request = fetch) {
  return buildClient({
    apiToken,
    fetchFn(url, options) {
      if (options.method !== "GET") throw new Error("Dry run allows only GET");
      return request(url, { ...options, redirect: "error" });
    },
  });
}

async function versions(client) {
  const records = new Map();
  const uploads = new Map();
  const paging = { perPage: 100, concurrency: 5 };
  for await (const item of client.items.listPagedIterator(
    { version: "current" },
    paging,
  )) {
    records.set(item.id, item.meta.current_version);
  }
  for await (const file of client.uploads.listPagedIterator({}, paging)) {
    // Uploads have no record version ID. Include metadata edits and file replacements.
    uploads.set(file.id, `${file.updated_at}:${file.md5}`);
  }
  return { records, uploads };
}

function reconcile(archive, snapshot, current) {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    throw new Error("Expected a JSON object keyed by source path");
  }
  const pages = new Set(archive.pages.map((item) => item.path));
  const remaining = {
    records: new Map(current.records),
    uploads: new Map(current.uploads),
  };
  const entries = Object.create(null);
  for (const [path, entry] of Object.entries(snapshot)) {
    const source = pages.has(path) ? remaining.records : remaining.uploads;
    const currentVersion = source.get(entry?.id);
    if (!currentVersion)
      throw new Error(`Missing or duplicate CMS mapping for ${path}`);
    source.delete(entry.id);
    entries[path] = { ...entry, currentVersion };
  }
  if (remaining.records.size || remaining.uploads.size) {
    throw new Error(
      "Unmapped CMS content. Supply a complete --snapshot to avoid duplicate creates.",
    );
  }
  return entries;
}

export async function liveReport(
  snapshot = {},
  client = readOnlyClient(readToken()),
) {
  try {
    const site = await client.site.find();
    const before = await versions(client);
    const archive = inventory();
    const result = report(archive, reconcile(archive, snapshot, before));
    const after = await versions(client);
    if (!isDeepStrictEqual(before, after)) {
      throw new Error(
        "CMS inventory or versions changed during the dry run. Run again.",
      );
    }
    result.destination = `${site.name} (${site.id}), primary environment`;
    result.verification = {
      records: before.records.size,
      uploads: before.uploads.size,
      versionsUnchanged: true,
    };
    return result;
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(
        `DatoCMS read failed (HTTP ${error.response.status}). Check DATOCMS_CMA_READ_TOKEN and its permissions.`,
      );
    }
    if (error instanceof TimeoutError)
      throw new Error("DatoCMS read timed out");
    throw error;
  }
}
