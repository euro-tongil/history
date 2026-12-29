import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Keep management credentials out of Astro's environment.
const env = new URL("../.env.local", import.meta.url);
const key = "DATOCMS_CDA_PUBLISHED_TOKEN";
if (!process.env[key] && existsSync(env)) {
  process.env[key] = parseEnv(readFileSync(env, "utf8"))[key] ?? "";
}
delete process.env.DATOCMS_CMA_SCHEMA_TOKEN;
delete process.env.DATOCMS_CMA_READ_TOKEN;

const { build } = await import("astro");
await build({ root: "./site" });
