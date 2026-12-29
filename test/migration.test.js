import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

function run(...args) {
  return execFileSync(process.execPath, ["migration/cli.js", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 2_000_000,
  });
}

const baseline = run("--dry-run", "--json");
const result = JSON.parse(baseline);
const { pages, uploads, changes, repairs, unresolved } = result;

test("the command requires dry-run mode and rejects writes", () => {
  assert.throws(() => run(), /--dry-run/);
  assert.throws(() => run("--dry-run", "--write"), /--write/);
});

test("repeated dry runs give the same inventory and empty destination plan", () => {
  assert.equal(run("--dry-run", "--json"), baseline);
  assert.equal(result.destination, "assumed empty");
  assert.equal(pages.length, 108);
  assert.equal(uploads.length, 433);
  const items = [...pages, ...uploads];
  for (const [kind, count] of Object.entries({
    index: 1,
    year: 93,
    article: 14,
    image: 418,
    document: 14,
    favicon: 1,
  })) {
    assert.equal(items.filter((item) => item.kind === kind).length, count);
    assert.equal(result.counts[kind], count);
  }
  assert.equal(new Set(changes.creates).size, items.length);
  assert.deepEqual(
    changes.creates,
    items.map((item) => item.path),
  );
  assert.deepEqual(changes.updates, []);
  assert.deepEqual(changes.skips, []);
  assert.deepEqual(changes.conflicts, []);
  const { records, storageBytes, bandwidth } = result.freePlan;
  assert.deepEqual(records, { projected: 108, limit: 300, exceeds: false });
  assert.equal(
    storageBytes.projected,
    uploads.reduce((sum, item) => sum + item.bytes, 0),
  );
  assert.equal(storageBytes.limit, 200_000_000);
  assert.equal(bandwidth.bytesPerUncachedAssetFetch, storageBytes.projected);
  assert.equal(bandwidth.monthlyLimitBytes, 10_000_000_000);
});

test("references retain anchors, downloads, linked originals and CSS backgrounds", () => {
  const index = pages.find((item) => item.path === "index.html");
  assert.deepEqual(index.anchors, ["i1909", "i1910"]);
  const link = index.references.find((r) => r.raw === "./pages/6t6.html#I64");
  assert.equal(link.path, "pages/6t6.html");
  assert.equal(link.anchor, "I64");
  assert.equal(link.status, "ok");
  const refs = pages.flatMap((page) => page.references);
  assert.ok(
    refs.some(
      (r) =>
        r.kind === "download" &&
        r.path === "assets/docs/Kap 3 Mannen med fullast mage.doc",
    ),
  );
  assert.ok(refs.some((r) => r.destination?.status === "external"));
  assert.ok(
    refs.some(
      (r) => r.destination?.path === "assets/images/foundationdayBIG.jpg",
    ),
  );
  assert.deepEqual(
    result.stylesheet.references.map((ref) => ref.path),
    ["assets/images/bakgrund.jpg", "assets/images/marble.jpg"],
  );
  assert.ok(
    result.stylesheet.references.every(
      (r) => r.status === "ok" && r.targetKind === "image",
    ),
  );
});

test("only confirmed repairs are proposed and unresolved URLs stay intact", () => {
  assert.equal(result.counts.missingLinks, 1);
  assert.equal(result.counts.missingImages, 12);
  const [chapter, ...thumbnails] = repairs;
  assert.equal(chapter.from, "years/1960.html");
  assert.equal(chapter.raw, "./6t6.htm#I62");
  assert.equal(chapter.replaceWith, "../pages/6t6.html#I62");
  assert.equal(thumbnails.length, 4);
  for (const item of thumbnails) {
    assert.equal(item.from, "years/2013.html");
    assert.equal(item.generateFrom, item.path.replace("small.jpg", ".jpg"));
    assert.ok(uploads.some((file) => file.path === item.generateFrom));
  }
  assert.equal(unresolved.length, 8);
  assert.ok(
    unresolved.every((r) => r.kind === "image" && r.status === "missing-file"),
  );
  const malmo = unresolved.find((r) => r.from === "years/2016.html");
  assert.equal(
    malmo.raw,
    "../assets/images/023%20aug%202016%20malm%f6%20moln%204.jpg",
  );
  assert.equal(malmo.path, "assets/images/023 aug 2016 malmö moln 4.jpg");
});

test("missing section anchors stay unresolved even on existing pages", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "archive-links-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const dir of ["years", "pages", "assets/docs", "assets/images"]) {
    mkdirSync(join(cwd, dir), { recursive: true });
  }
  writeFileSync(join(cwd, "styles.css"), "");
  writeFileSync(join(cwd, "assets/ffwp2.ico"), "");
  writeFileSync(
    join(cwd, "index.html"),
    '<a href="/history/pages/6t6.html#I62">Chapter</a>',
  );
  writeFileSync(join(cwd, "pages/6t6.html"), '<h2 id="I61">Section</h2>');
  writeFileSync(
    join(cwd, "years/1960.html"),
    '<a href="./6t6.htm#I62">Legacy chapter</a>',
  );
  const output = execFileSync(
    process.execPath,
    [resolve("migration/cli.js"), "--dry-run", "--json"],
    { cwd, encoding: "utf8" },
  );
  const { repairs, unresolved } = JSON.parse(output);
  assert.deepEqual(repairs, []);
  assert.deepEqual(
    unresolved.map((ref) => ref.status),
    ["missing-anchor", "missing-file"],
  );
});

function snapshotPath(t) {
  const dir = mkdtempSync(join(tmpdir(), "archive-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "snapshot.json");
}

test("a complete unchanged import skips every page and upload", (t) => {
  const path = snapshotPath(t);
  const snapshot = {};
  for (const item of [...pages, ...uploads]) {
    snapshot[item.path] = {
      id: item.path,
      importedSha256: item.sha256,
      importedVersion: "1",
      currentVersion: "1",
    };
  }
  writeFileSync(path, JSON.stringify(snapshot));
  const { changes } = JSON.parse(run("--dry-run", "--json", "--snapshot", path));
  assert.equal(changes.skips.length, 541);
  assert.deepEqual(changes.creates, []);
  assert.deepEqual(changes.updates, []);
  assert.deepEqual(changes.conflicts, []);
});

test("dry runs preserve a snapshot and protect edited CMS versions", (t) => {
  const path = snapshotPath(t);
  const saved = {
    id: "index",
    importedSha256: pages[0].sha256,
    importedVersion: "1",
    currentVersion: "1",
  };
  const snapshot = JSON.stringify({
    "index.html": saved,
    [uploads[0].path]: {
      ...saved,
      id: "image",
      importedSha256: "0".repeat(64),
    },
    [pages[1].path]: { ...saved, id: "year", currentVersion: "2" },
    [uploads[1].path]: {
      ...saved,
      id: "edited",
      importedSha256: uploads[1].sha256,
      currentVersion: "3",
    },
  });
  writeFileSync(path, snapshot);
  const runWithSnapshot = () => run("--dry-run", "--json", "--snapshot", path);
  const first = runWithSnapshot();
  assert.equal(runWithSnapshot(), first);
  assert.equal(readFileSync(path, "utf8"), snapshot);
  const { changes } = JSON.parse(first);
  assert.equal(changes.creates.length, 537);
  assert.deepEqual(changes.skips, [{ path: "index.html", id: "index" }]);
  assert.deepEqual(changes.updates, [{ path: uploads[0].path, id: "image" }]);
  assert.deepEqual(
    changes.conflicts.map((item) => item.id),
    ["year", "edited"],
  );
  writeFileSync(path, '{"index.html": {}}');
  assert.throws(runWithSnapshot, /Invalid snapshot entry/);
});

test("two sources cannot claim the same CMS record or upload", (t) => {
  const path = snapshotPath(t);
  const saved = {
    id: "shared",
    importedSha256: "0".repeat(64),
    importedVersion: "1",
    currentVersion: "1",
  };
  for (const [first, second] of [pages, uploads]) {
    writeFileSync(path, JSON.stringify({
      [first.path]: saved,
      [second.path]: saved,
    }));
    assert.throws(() => run("--dry-run", "--snapshot", path), /Duplicate CMS/);
  }
});

test("the summary distinguishes local downloads and flags monthly API limits", () => {
  const summary = run("--dry-run");
  assert.match(summary, /17 local downloads/);
  assert.match(summary, /25,000 CMA/);
  assert.match(summary, /100,000 CDA/);
});

test("the monthly bandwidth estimate counts whole uncached asset transfers", () => {
  // 118 transfers of 84,462,950 bytes fit in 10 GB. A 119th exceeds it.
  assert.equal(result.freePlan.bandwidth.maxMonthlyAssetTransfers, 118);
  assert.match(run("--dry-run"), /118 full asset transfers per month/);
});
