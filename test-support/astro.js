import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

export async function isolatedSite(t) {
  // Astro shares one prerender directory for all outputs outside the cwd.
  const outDir = await mkdtemp(resolve(".migration-test-"));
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
  const render = () => build({ root: "./site", outDir, logLevel: "silent" });
  const read = (file) => readFile(join(outDir, file), "utf8");
  return { outDir, tokens, render, read };
}
