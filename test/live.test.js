import assert from "node:assert/strict";
import { test } from "node:test";
import { liveReport, readOnlyClient } from "../migration/live.js";

function project({
  tracking = false,
  editRecord = false,
  replaceUpload = false,
} = {}) {
  let recordsRead = 0;
  let uploadsRead = 0;
  return {
    site: { find: async () => ({ name: "Test", id: "1" }) },
    itemTypes: {
      list: async () =>
        tracking ? [{ id: "tracker", api_key: "schema_migration" }] : [],
    },
    items: {
      async *listPagedIterator({ version }) {
        assert.equal(version, "current");
        recordsRead++;
        if (tracking) {
          yield {
            id: "migration",
            item_type: { id: "tracker" },
            meta: { current_version: "1" },
          };
        }
        yield {
          item_type: { id: "index" },
          id: "page",
          meta: { current_version: editRecord && recordsRead > 1 ? "3" : "2" },
        };
      },
    },
    uploads: {
      async *listPagedIterator() {
        uploadsRead++;
        yield {
          id: "icon",
          updated_at: "time",
          md5: replaceUpload && uploadsRead > 1 ? "new" : "original",
        };
      },
    },
  };
}

const snapshot = {
  "index.html": {
    id: "page",
    importedVersion: "1",
    importedSha256: "0".repeat(64),
    currentVersion: "1",
  },
  "assets/ffwp2.ico": {
    id: "icon",
    importedVersion: "time:original",
    importedSha256: "0".repeat(64),
  },
};

test("live dry run checks versions instead of trusting a stale snapshot", async () => {
  const result = await liveReport(snapshot, project());
  assert.deepEqual(result.verification, {
    records: 1,
    uploads: 1,
    versionsUnchanged: true,
  });
  assert.equal(result.changes.conflicts[0].currentVersion, "2");
  assert.equal(result.changes.updates[0].id, "icon");
  assert.equal(snapshot["index.html"].currentVersion, "1");
});

test("incomplete mappings and concurrent CMS changes stop the report", async () => {
  await assert.rejects(liveReport({}, project()), /Unmapped CMS content/);
  await assert.rejects(
    liveReport(snapshot, project({ editRecord: true })),
    /versions changed/,
  );
  await assert.rejects(
    liveReport(snapshot, project({ replaceUpload: true })),
    /versions changed/,
  );
});

test("management client blocks writes before sending any request", async () => {
  const methods = [];
  const client = readOnlyClient("test", async (_url, options) => {
    methods.push(options.method);
    return Response.json({
      data: { id: "1", type: "site", attributes: { name: "Test" } },
    });
  });
  assert.equal((await client.site.find()).name, "Test");
  await assert.rejects(
    client.items.create({ item_type: { id: "fake", type: "item_type" } }),
    /only GET/,
  );
  assert.deepEqual(methods, ["GET"]);
});

test("migration records count toward the plan without an archive mapping", async () => {
  const result = await liveReport(snapshot, project({ tracking: true }));
  assert.equal(result.verification.records, 2);
  assert.equal(result.freePlan.records.projected, result.pages.length + 1);
  assert.equal(result.changes.conflicts[0].currentVersion, "2");
});

test("embedded pictures belong to their page and still participate in version checks", async () => {
  const client = project();
  client.itemTypes.list = async () => [
    { id: "picture", api_key: "picture_block", modular_block: true },
  ];
  const pages = client.items.listPagedIterator;
  let version = 1;
  client.items.listPagedIterator = async function* (query) {
    yield* pages(query);
    yield {
      id: "photo",
      item_type: { id: "picture" },
      meta: { current_version: String(version) },
    };
    if (version > 1) version++;
  };
  const result = await liveReport(snapshot, client);
  assert.equal(result.verification.records, 1);
  version = 2;
  await assert.rejects(liveReport(snapshot, client), /versions changed/);
});

test("the archive report accounts for retained pilot uploads", async () => {
  const client = project();
  const list = client.uploads.listPagedIterator;
  client.uploads.listPagedIterator = async function* () {
    yield* list();
    yield { id: "old", updated_at: "old", md5: "file" };
  };
  const saved = structuredClone(snapshot);
  saved["assets/ffwp2.ico"].previous = [
    { id: "old", importedVersion: "old:file", importedSha256: "1".repeat(64) },
  ];
  const result = await liveReport(saved, client);
  assert.equal(result.verification.uploads, 2);
  assert.equal(result.changes.updates[0].id, "icon");
  const retained = saved["assets/ffwp2.ico"].previous[0];
  retained.importedVersion = "earlier:file";
  assert.equal(
    (await liveReport(saved, client)).changes.conflicts.at(-1).id,
    "old",
  );
  retained.importedSha256 = "bad";
  await assert.rejects(liveReport(saved, client), /Invalid retained/);
});
