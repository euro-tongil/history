import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildClient } from "@datocms/cma-client-node";
import createYearPage from "../schema/1798584759_createYearPage.js";
import { publishedYears } from "../site/src/years.js";

const invalidYears = ["", "944", "0194", "1944 ", "1944.html", "19440", "../index"];

test("the schema requests unique years and validation on draft saves", async () => {
  const requests = [];
  const client = buildClient({
    apiToken: "offline",
    async fetchFn(url, { body }) {
      const { data } = JSON.parse(body);
      requests.push(data);
      return Response.json({
        data: { id: data.attributes.api_key, relationships: {}, ...data },
      });
    },
  });
  await createYearPage(client);
  const [model, year, featured, body] = requests.map((r) => r.attributes);
  assert.equal(model.api_key, "year_page");
  assert.equal(model.draft_mode_active, true);
  assert.equal(model.draft_saving_active, false);
  assert.deepEqual(
    [year, featured, body].map((f) => [f.api_key, f.label, f.field_type]),
    [
      ["year", "År", "string"],
      ["featured", "Markerat år", "boolean"],
      ["body", "Innehåll", "structured_text"],
    ],
  );
  assert.deepEqual(year.validators.unique, {});
  assert.deepEqual(year.validators.required, {});
  const format = new RegExp(year.validators.format.custom_pattern);
  assert.match("1944", format);
  for (const invalid of invalidYears) {
    assert.doesNotMatch(invalid, format);
  }
  assert.equal(featured.default_value, false);
  assert.deepEqual(body.validators.required, {});
});

function page(year, text) {
  return {
    year,
    featured: year === "1935",
    body: {
      value: {
        schema: "dast",
        document: {
          type: "root",
          children: [
            {
              type: "paragraph",
              children: [{ type: "span", value: text }],
            },
            {
              type: "paragraph",
              children: [
                { type: "span", value: "4 maj", marks: ["strong"] },
                { type: "span", value: " " },
                {
                  type: "link",
                  url: "https://example.org/",
                  children: [{ type: "span", value: "Läs mer" }],
                },
              ],
            },
          ],
        },
      },
    },
  };
}

test("unavailable, incomplete or ambiguous published data stops the build", async () => {
  const query = (...allYearPages) =>
    publishedYears("offline", async () =>
      Response.json({ data: { allYearPages } }),
    );
  await assert.rejects(publishedYears(""), /Missing DATOCMS/);
  await assert.rejects(query(), /No published/);
  await assert.rejects(
    publishedYears("offline", async () =>
      Response.json({ data: { allYearPages: null } }),
    ),
    /No published/,
  );
  for (const year of invalidYears) {
    await assert.rejects(query(page(year, "A")), /Invalid/);
  }
  await assert.rejects(
    query(page("1944", "A"), page("1944", "B")),
    /duplicate/,
  );
  await assert.rejects(
    query({ year: "1944", body: null }),
    /Missing published/,
  );
  await assert.rejects(
    publishedYears("offline", async () => Response.json({ errors: [{}] })),
    /DatoCMS published query failed/,
  );
});

test("Astro serves the published version at the archive paths without credentials", async (t) => {
  const outDir = await mkdtemp(join(tmpdir(), "history-"));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  const tokens = {
    DATOCMS_CDA_PUBLISHED_TOKEN: "test-published-only",
    DATOCMS_CMA_SCHEMA_TOKEN: "test-schema-only",
    DATOCMS_CMA_READ_TOKEN: "test-reads-only",
  };
  for (const [key, value] of Object.entries({
    ...tokens,
    ASTRO_TELEMETRY_DISABLED: "1",
  })) {
    const original = process.env[key];
    t.after(() => {
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    });
    process.env[key] = value;
  }

  const { build } = await import("astro");
  let published = "Första texten";
  let draft = published;
  const request = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://graphql.datocms.com/");
    const headers = new Headers(init.headers);
    assert.equal(headers.get("authorization"), "Bearer test-published-only");
    const preview = headers.has("x-include-drafts");
    assert.equal(headers.get("x-exclude-invalid"), "true");
    const { query } = JSON.parse(init.body);
    assert.match(query, /allYearPages\(first: 300, orderBy: \[year_ASC\]\)/);
    const allYearPages = [
      page("1935", preview ? draft : published),
      page("1946", "Senare"),
    ];
    if (preview) allYearPages.push(page("1947", "Utkast"));
    return Response.json({ data: { allYearPages } });
  });
  const render = () => build({ root: "./site", outDir, logLevel: "silent" });
  const read = (file) => readFile(join(outDir, file), "utf8");
  await render();
  assert.equal(request.mock.callCount(), 1);
  const html = await read("years/1935.html");
  assert.match(html, /<html lang="sv">/);
  assert.match(html, /href="\/history\/styles.css"/);
  assert.match(
    html,
    /<main class="content"><h2 id="i1935">1935<\/h2><p>Första texten<\/p>/,
  );
  assert.match(
    html,
    /<strong>4 maj<\/strong> <a href="https:\/\/example.org\/">Läs mer<\/a>/,
  );
  assert.deepEqual((await readdir(join(outDir, "years"))).sort(), [
    "1935.html",
    "1946.html",
  ]);
  assert.equal(html.match(/href="\.\/1946.html"/g).length, 2);
  assert.equal(html.match(/class="nav-disabled"/g).length, 2);
  assert.equal(html.match(/href="\.\.\/index.html"/g).length, 2);
  assert.match(
    await read("index.html"),
    /href="\/history\/years\/1935.html"><strong>1935/,
  );
  for (const asset of [
    "styles.css",
    "assets/images/bakgrund.jpg",
    "assets/ffwp2.ico",
  ]) {
    assert.deepEqual(
      await readFile(join(outDir, asset)),
      await readFile(asset),
    );
  }
  for (const file of await readdir(outDir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (file.isDirectory()) continue;
    const bytes = await readFile(join(file.parentPath, file.name));
    for (const token of Object.values(tokens))
      assert.ok(!bytes.includes(token));
  }

  draft = "Ändrad text";
  await render();
  assert.equal(await read("years/1935.html"), html);
  published = draft;
  await render();
  assert.match(await read("years/1935.html"), /<p>Ändrad text<\/p>/);
  assert.equal(request.mock.callCount(), 3);
});
