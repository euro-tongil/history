import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { inventory } from "./inventory.js";
import { report } from "./report.js";

function printSummary(result) {
  const { counts, changes, repairs, unresolved, freePlan } = result;
  const check = result.verification;
  console.log(`Dry run only. Destination: ${result.destination}.`);
  if (check) {
    console.log(
      `Unchanged before and after: ${check.records} CMS records, ${check.uploads} uploads and their versions.`,
    );
  } else console.log("No CMS requests.");
  console.log(
    `Pages: ${counts.index} index, ${counts.year} years, ${counts.article} articles`,
  );
  console.log(
    `Assets: ${counts.image} images (including ${counts.backgrounds} CSS backgrounds), ${counts.document} documents, ${counts.favicon} favicon`,
  );
  console.log(
    `References: ${counts.linkedImages} linked images, ${counts.downloads} local downloads, ${counts.external} external links`,
  );
  console.log(
    `Broken links: ${counts.missingLinks}. Missing images: ${counts.missingImages}.`,
  );
  for (const [action, entries] of Object.entries(changes)) {
    console.log(`${action}: ${entries.length}`);
  }
  for (const { path, importedVersion, currentVersion } of changes.conflicts) {
    console.log(
      `  Protected: ${path} (CMS version ${importedVersion} → ${currentVersion})`,
    );
  }
  console.log(`\nProposed repairs (${repairs.length})`);
  for (const { from, raw, replaceWith, generateFrom } of repairs) {
    console.log(
      `  ${from}: ${raw} → ${replaceWith ?? "generate from " + generateFrom}`,
    );
  }
  console.log(`\nUnresolved references (${unresolved.length})`);
  for (const { from, raw, status } of unresolved) {
    console.log(`  ${from}: ${raw} (${status})`);
  }

  const { records, storageBytes, bandwidth, verifyAfterConversion } = freePlan;
  const mb = (storageBytes.projected / 1e6).toFixed(2);
  console.log("\nDatoCMS Free plan estimates");
  console.log(`  Records: ${records.projected} / ${records.limit}`);
  console.log(`  Storage: ${mb} / ${storageBytes.limit / 1e6} MB`);
  console.log(
    `  Assets per full uncached build: ${mb} MB (${bandwidth.monthlyLimitBytes / 1e9} GB monthly limit)`,
  );
  if (bandwidth.maxMonthlyAssetTransfers !== null) {
    console.log(
      `  At most ${bandwidth.maxMonthlyAssetTransfers} full asset transfers per month before API responses and other traffic.`,
    );
  }
  if (records.exceeds || storageBytes.exceeds)
    console.log("  WARNING: Free plan exceeded");
  for (const check of verifyAfterConversion) console.log(`  ${check}`);
  console.log(
    "\nUse --json for all paths, anchors, references and planned changes.",
  );
}

try {
  const { values } = parseArgs({
    options: {
      "dry-run": { type: "boolean" },
      live: { type: "boolean" },
      json: { type: "boolean" },
      snapshot: { type: "string" },
    },
  });
  if (!values["dry-run"]) {
    throw new Error(
      "Usage: pnpm migrate --dry-run [--live] [--snapshot file.json] [--json]",
    );
  }
  const snapshot =
    values.snapshot === undefined
      ? undefined
      : JSON.parse(readFileSync(values.snapshot, "utf8"));
  let result;
  if (values.live) {
    const { liveReport } = await import("./live.js");
    result = await liveReport(snapshot);
  } else {
    result = report(inventory(), snapshot);
  }
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else printSummary(result);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
