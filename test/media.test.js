import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { isolatedSite } from "../test-support/astro.js";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";

const pilot = (args = [], input = "") =>
  JSON.parse(
    execFileSync(
      process.execPath,
      ["migration/1974.js", "--dry-run", ...args],
      { input, stdio: "pipe", encoding: "utf8" },
    ),
  );
test("1974 imports the actual eleven thumbnail links and both inline photos", () => {
  const { body, uploads } = pilot();
  const images = body.document.children
    .flatMap((n) => n.children ?? [])
    .filter((n) => n.type === "inlineBlock")
    .map((n) => n.item);
  assert.equal(uploads.length, 24);
  assert.equal(images.length, 13);
  assert.equal(images[0].original, "assets/images/reagan_and_gordievsky.jpg");
  assert.equal(images[1].display_width, 524);
  for (let i = 1; i <= 11; i++) {
    const image = images[i + 1];
    assert.equal(image.original, `assets/images/k${i}.gif`);
    assert.equal(image.thumbnail, `assets/images/k${i}tmb.gif`);
    assert.equal(image.destination, "enlarge");
    assert.equal(image.display_width, 50);
  }
});

test("published pictures and downloads work entirely from the static archive", async (t) => {
  const { outDir, render, read } = await isolatedSite(t);
  const origin = "https://www.datocms-assets.com/241823/";
  const file = (id, format, archivePath = null) => ({
    id,
    url: origin + id,
    format,
    customData: { archivePath },
  });
  const image = {
    ...file("photo", "jpg"),
    width: 600,
    height: 300,
    alt: "Årsmöte",
    title: "Bildtext",
  };
  const block = {
    __typename: "PictureBlockRecord",
    id: "a",
    original: image,
    displayWidth: 120,
    alignment: "center",
    framed: true,
    destination: "enlarge",
  };
  const blocks = [
    block,
    {
      ...block,
      id: "b",
      destination: "external",
      externalUrl: "https://example.org/",
    },
    { ...block, id: "c", destination: "none" },
    { ...block, id: "missing", destination: "external", externalUrl: "" },
  ];
  const inlineBlocks = [
    {
      ...block,
      id: "d",
      original: file("large", "gif", "assets/images/k1.gif"),
      thumbnail: {
        ...file("small", "gif", "assets/images/k1tmb.gif"),
        width: 50,
        height: 73,
      },
      displayWidth: 50,
    },
    {
      __typename: "DocumentBlockRecord",
      id: "e",
      attachment: {
        ...file("doc", "pdf", "assets/docs/År 1.pdf"),
        title: "Hämta",
      },
    },
  ];
  const children = [
    ...blocks.map(({ id }) => ({ type: "block", item: id })),
    {
      type: "paragraph",
      children: inlineBlocks.map(({ id }) => ({
        type: "inlineBlock",
        item: id,
      })),
    },
  ];
  const body = {
    blocks,
    inlineBlocks,
    value: { schema: "dast", document: { type: "root", children } },
  };
  const pdf = await readFile("assets/docs/6princip.pdf");
  const bytes = new Map([
    ["doc", pdf],
    ["large", await readFile("assets/images/k1.gif")],
    ["small", await readFile("assets/images/k1tmb.gif")],
    [
      "photo",
      await sharp({
        create: { width: 600, height: 300, channels: 3, background: "blue" },
      })
        .withMetadata({ orientation: 6 })
        .jpeg()
        .toBuffer(),
    ],
  ]);
  const cache = await mkdtemp(outDir + "-cache-");
  t.after(() => rm(cache, { recursive: true, force: true }));
  const previous = process.env.ARCHIVE_MEDIA_CACHE;
  process.env.ARCHIVE_MEDIA_CACHE = cache;
  t.after(() => {
    if (previous === undefined) delete process.env.ARCHIVE_MEDIA_CACHE;
    else process.env.ARCHIVE_MEDIA_CACHE = previous;
  });
  let badDownload = false;
  const downloads = [];
  const checksum = (id) =>
    createHash("md5").update(bytes.get(id)).digest("hex");
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "https://graphql.datocms.com/") {
      assert.match(JSON.parse(init.body).query, /inlineBlocks/);
      for (const asset of [
        image,
        inlineBlocks[0].original,
        inlineBlocks[0].thumbnail,
        inlineBlocks[1].attachment,
      ])
        asset.md5 = checksum(asset.id);
      return Response.json({
        data: { allYearPages: [{ year: "1974", body }] },
      });
    }
    downloads.push(url);
    assert.ok(url.startsWith(origin));
    assert.ok(!init?.headers?.authorization);
    return new Response(
      badDownload ? "stale" : bytes.get(url.slice(origin.length)),
    );
  });
  await render();
  const html = await read("years/1974.html");
  assert.doesNotMatch(html, /datocms/);
  assert.match(
    html,
    /href="\/history\/assets\/docs\/%C3%85r%201.pdf"[^>]*download[^>]*>Hämta/,
  );
  assert.deepEqual(await readFile(join(outDir, "assets/docs/År 1.pdf")), pdf);
  assert.deepEqual(
    await readFile(join(outDir, "assets/docs/uc in estonia 1998.docx")),
    await readFile("assets/docs/uc in estonia 1998.docx"),
  );
  assert.match(
    html,
    /href="\/history\/assets\/images\/k1.gif"><img src="\/history\/assets\/images\/k1tmb.gif"/,
  );
  assert.match(html, /href="https:\/\/example.org\/"/);
  assert.match(html, /alt="Årsmöte"/);
  assert.match(html, /Bildtext/);
  assert.match(html, /class="archive-picture center framed"/);
  assert.match(html, /aria-label="Förstora k1.gif"/);
  assert.match(html, /width="120" height="240"/);
  assert.equal(html.match(/<a [^>]+><img/g).length, 3);
  const [, original, thumb] = html.match(
    /href="\/history\/(assets\/uploads\/[^"]+)"><img src="\/history\/([^"]+)"/,
  );
  assert.deepEqual(await readFile(join(outDir, original)), bytes.get("photo"));
  const preview = await sharp(join(outDir, thumb)).metadata();
  assert.deepEqual([preview.width, preview.height], [120, 240]);
  assert.equal(downloads.length, 4);
  downloads.length = 0;
  await render();
  assert.deepEqual(downloads, []);
  bytes.set("large", await readFile("assets/images/k2.gif"));
  badDownload = true;
  await assert.rejects(render, /Invalid download/);
  badDownload = false;
  downloads.length = 0;
  await render();
  assert.deepEqual(downloads, [origin + "large"]);
  assert.deepEqual(
    await readFile(join(outDir, "assets/images/k1.gif")),
    bytes.get("large"),
  );
});

test("the 1974 draft uses the matching upload IDs even when the inventory is out of order", () => {
  const snapshot = Object.fromEntries(
    pilot()
      .uploads.reverse()
      .map(({ path, sha256 }, i) => [
        path,
        {
          id: "file" + i,
          importedSha256: sha256,
          importedVersion: "1",
          currentVersion: "1",
        },
      ]),
  );
  const result = pilot(["--snapshot", "-"], JSON.stringify(snapshot));
  const pair = result.body.document.children
    .flatMap((n) => n.children ?? [])
    .find((n) => n.item?.destination === "enlarge").item;
  assert.equal(pair.original.upload_id, snapshot["assets/images/k1.gif"].id);
  assert.equal(
    pair.thumbnail.upload_id,
    snapshot["assets/images/k1tmb.gif"].id,
  );
  const first = snapshot["assets/images/k1.gif"];
  first.currentVersion = "2";
  assert.throws(
    () => pilot(["--snapshot", "-"], JSON.stringify(snapshot)),
    /stale/,
  );
  first.currentVersion = "1";
  first.id = snapshot["assets/images/k1tmb.gif"].id;
  assert.throws(
    () => pilot(["--snapshot", "-"], JSON.stringify(snapshot)),
    /Duplicate/,
  );
});
