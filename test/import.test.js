import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cpSync,
  writeFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { importYears } from "../migration/import.js";

function pilot(t) {
  const dir = mkdtempSync(join(tmpdir(), "years-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "snapshot.json");
  const records = [],
    media = [];
  const client = {
    site: { find: async () => ({ id: "241823" }) },
    itemTypes: {
      list: async () =>
        ["year_page", "picture_block"].map((api_key) => ({
          api_key,
          id: api_key,
        })),
    },
    uploads: {
      async *listPagedIterator() {
        yield* structuredClone(media);
      },
      async createFromLocalFile({ localPath, default_field_metadata }) {
        const md5 = createHash("md5")
          .update(readFileSync(localPath))
          .digest("hex");
        const upload = {
          id: "u" + media.length,
          default_field_metadata,
          md5,
          created_at: "today",
          updated_at: "today",
        };
        media.push(upload);
        return structuredClone(upload);
      },
    },
    items: {
      async *listPagedIterator() {
        yield* structuredClone(records);
      },
      async create(data) {
        const record = { ...data, meta: { current_version: "1" } };
        records.push(record);
        return structuredClone(record);
      },
    },
  };
  return {
    file,
    records,
    media,
    client,
    run: (write = false) => importYears({ client, file, write }),
  };
}

test("pilot predictions agree with writes, then every year and picture skips", async (t) => {
  const { run, records, media, file } = pilot(t);
  const plan = await run();
  assert.equal(plan.changes.creates.length, 26);
  assert.equal(existsSync(file), false);
  assert.deepEqual([records.length, media.length], [0, 0]);
  const result = await run(true);
  for (const key of ["changes", "repairs", "unresolved"])
    assert.deepEqual(result[key], plan[key]);
  assert.deepEqual([records.length, media.length], [2, 24]);
  const before = structuredClone([records, media]);
  assert.equal((await run(true)).changes.skips.length, 26);
  assert.deepEqual([records, media], before);
});

test("lost responses after an upload and a record save resume with identical content and references", async (t) => {
  const clean = pilot(t);
  await clean.run(true);
  const { client, run, media, records } = pilot(t);
  for (const [collection, key] of [
    [client.uploads, "createFromLocalFile"],
    [client.items, "create"],
  ]) {
    const save = collection[key];
    collection[key] = async (data) => {
      await save(data);
      throw Error("connection lost");
    };
    await assert.rejects(run(true), /connection lost/);
    collection[key] = save;
  }
  const plan = await run();
  assert.equal(plan.changes.skips.length, 25);
  assert.deepEqual((await run(true)).changes, plan.changes);
  assert.deepEqual(media, clean.media);
  assert.deepEqual(
    records.map((r) => r.body),
    clean.records.map((r) => r.body),
  );
  assert.equal((await run()).changes.skips.length, 26);
});

function editableArchive(t) {
  const root = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "source-"));
  for (const name of ["years", "pages", "index.html", "styles.css", "assets"])
    cpSync(name, join(dir, name), { recursive: true, mode: 2 });
  process.chdir(dir);
  t.after(() => {
    process.chdir(root);
    rmSync(dir, { recursive: true, force: true });
  });
}

test("a correction applies once and stale record writes protect the editor", async (t) => {
  editableArchive(t);
  const { client, run, records } = pilot(t);
  await run(true);
  const path = "years/1944.html";
  const record = records[0];
  const edit = (text) =>
    writeFileSync(
      path,
      readFileSync(path, "utf8").replace(
        "</main>",
        "<p>" + text + "</p></main>",
      ),
    );
  edit("Correction");
  client.items.update = async (id, { body, meta }) => {
    assert.equal(id, record.id);
    assert.equal(meta.current_version, "1");
    Object.assign(record, { body, meta: { current_version: "2" } });
    return structuredClone(record);
  };
  const plan = await run();
  assert.deepEqual(plan.changes.updates, [{ path, id: record.id }]);
  assert.deepEqual((await run(true)).changes, plan.changes);
  assert.match(JSON.stringify(record.body), /Correction/);
  assert.equal((await run(true)).changes.skips.length, 26);
  edit("Later");
  client.items.find = async () => structuredClone(record);
  client.items.update = async (id, { meta }) => {
    assert.equal(meta.current_version, "2");
    record.meta.current_version = "3";
    record.body.document.children[0].children[0].value = "Editor";
    throw Object.assign(Error("stale"), {
      findError: (code) => code === "STALE_ITEM_VERSION",
    });
  };
  const conflict = [
    { path, id: record.id, importedVersion: "2", currentVersion: "3" },
  ];
  assert.deepEqual((await run(true)).changes.conflicts, conflict);
  assert.deepEqual((await run()).changes.conflicts, conflict);
  assert.deepEqual((await run(true)).changes.conflicts, conflict);
  assert.match(JSON.stringify(record.body), /Editor/);
});

test("pilot CLI requires an explicit mode, live destination and snapshot", async () => {
  const { spawnSync } = await import("node:child_process");
  for (const flags of [
    ["--write"],
    ["--dry-run", "--write", "--live", "--snapshot", "x"],
    ["--dry-run", "--live"],
  ]) {
    const result = spawnSync(
      process.execPath,
      ["migration/cli.js", "--pilot", ...flags],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Usage:/);
  }
});

test("a replacement photo survives interruption and rebinds its page exactly once", async (t) => {
  editableArchive(t);
  const { client, run, records, media } = pilot(t);
  await run(true);
  const original = media[0];
  const path = original.default_field_metadata.custom_data.sv.archivePath;
  const first = readFileSync(path);
  writeFileSync(path, "replacement");
  const plan = await run();
  assert.deepEqual(
    plan.changes.updates.map((u) => u.path),
    [path, "years/1974.html"],
  );
  client.uploads.find = async () => structuredClone(original);
  const save = client.uploads.createFromLocalFile;
  client.uploads.createFromLocalFile = async (data) => {
    await save(data);
    throw Error("lost replacement");
  };
  await assert.rejects(run(true), /lost replacement/);
  client.uploads.createFromLocalFile = save;
  client.items.update = async (id, { body }) => {
    const record = records.find((r) => r.id === id);
    Object.assign(record, { body, meta: { current_version: "2" } });
    return structuredClone(record);
  };
  assert.deepEqual(
    (await run(true)).changes.updates.map((u) => u.path),
    ["years/1974.html"],
  );
  assert.match(JSON.stringify(records[1].body), /"upload_id":"u24"/);
  assert.equal((await run(true)).changes.skips.length, 26);
  assert.equal(media.length, 25);
  client.uploads.find = async (id) =>
    structuredClone(media.find((m) => m.id === id));
  writeFileSync(path, first);
  await run(true);
  assert.match(JSON.stringify(records[1].body), /"upload_id":"u0"/);
  assert.equal(media.length, 25);
  media[0].updated_at = "edited";
  writeFileSync(path, "another");
  assert.equal((await run(true)).changes.conflicts[0].path, path);
  assert.equal(media.length, 25);
});
