import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

function convert(input) {
  return JSON.parse(
    execFileSync(
      process.execPath,
      ["migration/1944.js", input ? "--sample" : "--dry-run"],
      { input },
    ),
  );
}

test("1944 imports as one draft with inherited green, inline purple and intact links", () => {
  const { year, body } = convert();
  assert.equal(year, "1944");
  const blocks = body.document.children;
  assert.equal(blocks[0].type, "paragraph");
  const [green, october, ...rules] = blocks.slice(-4);
  const world = green.children.find((span) => span.value === "Världen:");
  assert.deepEqual(world.marks.sort(), ["emphasis", "strong", "text-green"]);
  const [before, arrest, after, link] = october.children;
  assert.equal(before.value, "okt Han ");
  assert.equal(arrest.value, "arresteras (första gången)");
  assert.deepEqual(arrest.marks, ["text-color-aa00ff"]);
  assert.match(after.value, /^, som/);
  assert.equal(after.marks, undefined);
  assert.equal(link.url, "http://www.euro-tongil.org/swedish/tortyr.htm");
  assert.deepEqual(link.meta, [{ id: "target", value: "_blank" }]);
  assert.deepEqual(
    rules.map((b) => b.type),
    ["thematicBreak", "thematicBreak"],
  );
});

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("the isolated build preserves the palette, nested formatting and paragraph layout", async (t) => {
  const sample = convert(`<main><div class="text-green">
 <h3 align="center">Rubrik <span class="text-blue">blå</span></h3>
 <p align="justify"><b>före <font color="red">ord</font> efter</b>.</p>
 <p align="left"><a href="./1944.html"><i>gå <u class="text-magenta">hit</u></i></a></p></div>
 <ol><li><font size="1" color="#348017">ett</font></li></ol>
 <ul><li><span class="font-size-2 text-color-990066">två</span></li></ul>
 <p><font size="4">fyra</font><font size="5" color="#AA00FF">fem</font></p><hr></main>`);
  const outDir = await mkdtemp(join(tmpdir(), "palette-"));
  t.after(() => rm(outDir, { recursive: true, force: true }));
  const original = process.env.DATOCMS_CDA_PUBLISHED_TOKEN;
  process.env.DATOCMS_CDA_PUBLISHED_TOKEN = "offline";
  t.after(() => {
    if (original === undefined) delete process.env.DATOCMS_CDA_PUBLISHED_TOKEN;
    else process.env.DATOCMS_CDA_PUBLISHED_TOKEN = original;
  });
  const allYearPages = [convert(), { ...sample, year: "1945" }].map((page) => ({
    ...page,
    body: { value: page.body },
  }));
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { allYearPages } }),
  );
  const { build } = await import("astro");
  await build({ root: "./site", outDir, logLevel: "silent" });
  const read = (file) => readFile(join(outDir, file), "utf8");
  const year = await read("years/1944.html");
  assert.match(
    year,
    /okt Han <span class="text-color-aa00ff">arresteras \(första gången\)<\/span>, som/,
  );
  assert.match(
    year,
    /<em><strong><span class="text-green">Världen:<\/span><\/strong><\/em>/,
  );
  assert.match(year, /tortyr.htm" target="_blank">tortyr!<\/a>/);
  assert.match(year, /4 maj 1944<\/strong><br\s*\/?> Hans/);
  const html = await read("years/1945.html");
  assert.ok(
    html.includes(
      '<h3 class="text-center"><span class="text-green">Rubrik </span><span class="text-blue">blå</span></h3>',
    ),
  );
  assert.ok(
    html.includes(
      '<p class="text-justify"><strong><span class="text-green">före </span></strong><strong><span class="text-red">ord</span></strong><strong><span class="text-green"> efter</span></strong><span class="text-green">.</span>',
    ),
  );
  assert.ok(
    html.includes(
      '<p class="text-left" style="text-align: left"><a href="./1944.html"><em><span class="text-green">gå </span></em><em><u><span class="text-magenta">hit</span></u></em></a>',
    ),
  );
  assert.match(
    html,
    /<ol><li><p><span class="text-color-348017 font-size-1">ett/,
  );
  assert.match(
    html,
    /<ul><li><p><span class="text-color-990066 font-size-2">två/,
  );
  assert.match(
    html,
    /<span class="font-size-4">fyra<\/span><span class="text-color-aa00ff font-size-5">fem<\/span><\/p><hr/,
  );
  const css = await read("styles.css");
  for (const [name, hex] of Object.entries({
    red: "ff0000",
    green: "008000",
    blue: "0000ff",
    magenta: "ff00ff",
    "color-348017": "348017",
    "color-aa00ff": "aa00ff",
    "color-990066": "990066",
  })) {
    assert.ok(css.includes(`.text-${name} {\n  color: #${hex};`));
  }
});

test("the 1944 import refuses to write without an explicit mode", () => {
  assert.throws(
    () =>
      execFileSync(
        process.execPath,
        ["migration/1944.js", "--write", "--dry-run"],
        { stdio: "pipe" },
      ),
    /Usage/,
  );
});
