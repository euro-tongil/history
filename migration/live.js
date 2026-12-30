import { ApiError, buildClient, TimeoutError } from "@datocms/cma-client-node";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual, parseEnv } from "node:util";
import { inventory } from "./inventory.js";
import { report } from "./report.js";

function readToken(name = "DATOCMS_CMA_READ_TOKEN") {
  if (process.env[name]) return process.env[name];
  const file = readFileSync(".env.local", "utf8");
  const token = parseEnv(file)[name];
  if (!token) throw new Error(`Missing ${name} in .env.local`);
  return token;
}

export function pilotClient(write) {
  return write
    ? buildClient({
        apiToken: readToken("DATOCMS_CMA_SCHEMA_TOKEN"),
        environment: "main",
      })
    : readOnlyClient(readToken(), fetch, "main");
}

export function readOnlyClient(
  apiToken,
  request = fetch,
  environment = undefined,
) {
  return buildClient({
    apiToken,
    environment,
    fetchFn(url, options) {
      if (options.method !== "GET") throw new Error("Dry run allows only GET");
      return request(url, { ...options, redirect: "error" });
    },
  });
}

/**
 * @typedef {{ perPage: number, concurrency: number }} Paging
 * @typedef {{ id: string, item_type: { id: string }, meta: { current_version: string } }} RecordVersion
 * @typedef {{ id: string, updated_at: string | null, md5: string }} UploadVersion
 */

/**
 * @template Query, Entry
 * @typedef {{ listPagedIterator(query: Query, paging: Paging): AsyncIterable<Entry> }} Collection
 */

/**
 * @typedef {object} InventoryClient
 * @property {{ find(): Promise<{ name: string, id: string }> }} site
 * @property {{ list(): Promise<{ id: string, api_key: string, modular_block?: boolean }[]> }} itemTypes
 * @property {Collection<{ version: "current" }, RecordVersion>} items
 * @property {Collection<{}, UploadVersion>} uploads
 */

export function version(item) {
  return item.meta?.current_version ?? `${item.updated_at}:${item.md5}`;
}

/** @param {InventoryClient} client */
async function versions(client) {
  const models = await client.itemTypes.list();
  const blockTypes = new Set(
    models.filter((m) => m.modular_block).map((m) => m.id),
  );
  const blocks = new Map();
  const tracker = models.find((model) => model.api_key === "schema_migration");
  const migrations = new Map();
  const records = new Map();
  const uploads = new Map();
  const paging = { perPage: 100, concurrency: 5 };
  for await (const item of client.items.listPagedIterator(
    { version: "current" },
    paging,
  )) {
    if (blockTypes.has(item.item_type.id)) {
      blocks.set(item.id, item.meta.current_version);
      continue;
    }
    const collection = item.item_type.id === tracker?.id ? migrations : records;
    collection.set(item.id, item.meta.current_version);
  }
  for await (const file of client.uploads.listPagedIterator({}, paging)) {
    // Uploads have no record version ID. Include metadata edits and file replacements.
    uploads.set(file.id, version(file));
  }
  return { records, migrations, uploads, blocks };
}

/** @param {InventoryClient} [client] */
export async function liveReport(
  snapshot = {},
  client = readOnlyClient(readToken()),
) {
  try {
    const site = await client.site.find();
    const before = await versions(client);
    const archive = inventory();
    const result = report(archive, snapshot, before);
    const after = await versions(client);
    if (!isDeepStrictEqual(before, after)) {
      throw new Error(
        "CMS inventory or versions changed during the dry run. Run again.",
      );
    }
    result.destination = `${site.name} (${site.id}), primary environment`;
    result.verification = {
      records: before.records.size + before.migrations.size,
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
