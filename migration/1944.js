import { readFileSync } from "node:fs";
import { convert } from "./year.js";

async function saveDraft(page) {
  const { buildClient, ApiError } = await import("@datocms/cma-client-node");
  const { parseEnv, isDeepStrictEqual } = await import("node:util");
  const key = "DATOCMS_CMA_SCHEMA_TOKEN";
  const apiToken =
    process.env[key] || parseEnv(readFileSync(".env.local", "utf8"))[key];
  if (!apiToken) throw new Error("Missing " + key);
  const client = buildClient({ apiToken, environment: "main" });
  try {
    if ((await client.site.find()).id !== "241823")
      throw new Error("Unexpected DatoCMS project");
    const { id } = await client.itemTypes.find("year_page");
    const existing = await client.items.list({
      filter: { type: id, fields: { year: { eq: page.year } } },
      version: "current",
    });
    if (existing.length)
      return { skipped: existing[0].id, reason: "1944 already exists" };
    const draft = await client.items.create({
      ...page,
      item_type: { type: "item_type", id },
    });
    const saved = await client.items.find(draft.id, { version: "current" });
    if (
      saved.meta.status !== "draft" ||
      !isDeepStrictEqual(saved.body, page.body)
    )
      throw new Error("Check saved draft " + draft.id);
    return { draft: draft.id, version: saved.meta.current_version };
  } catch (error) {
    if (error instanceof ApiError)
      throw new Error(
        "DatoCMS rejected the import: " +
          error.response.status +
          " " +
          JSON.stringify(error.errors.map((e) => e.attributes.code)),
      );
    throw error;
  }
}
const mode = process.argv[2];
if (
  process.argv.length !== 3 ||
  !["--dry-run", "--sample", "--write"].includes(mode)
)
  throw new Error(
    "Usage: node migration/1944.js --dry-run | --sample | --write",
  );
const page = convert(
  readFileSync(mode === "--sample" ? 0 : "years/1944.html", "utf8"),
  "1944",
);
console.log(JSON.stringify(mode === "--write" ? await saveDraft(page) : page));
