function checkReferences({ pages, stylesheet }) {
  const repairs = [];
  const unresolved = [];
  const chapter = pages.find((page) => page.path === "pages/6t6.html");

  for (const { path: from, references } of [...pages, stylesheet]) {
    for (const ref of references) {
      if (ref.status === "ok" || ref.status === "external") continue;
      const issue = { from, ...ref };
      if (
        from === "years/1960.html" &&
        ref.raw === "./6t6.htm#I62" &&
        chapter?.anchors.includes("I62")
      ) {
        repairs.push({ ...issue, replaceWith: "../pages/6t6.html#I62" });
      } else if (
        from === "years/2013.html" &&
        ref.kind === "image" &&
        ref.status === "missing-file" &&
        /^assets\/images\/blessing 190213_[2-5]small\.jpg$/.test(ref.path) &&
        ref.destination?.status === "ok" &&
        ref.destination.path === ref.path.replace("small.jpg", ".jpg")
      ) {
        repairs.push({ ...issue, generateFrom: ref.destination.path });
      } else {
        unresolved.push(issue);
      }
    }
  }
  return { repairs, unresolved };
}

// The snapshot pairs the last successful import with the current CMS version.
// A newer editorial version always takes precedence over local changes.
function planChanges({ pages, uploads }, snapshot = {}, live) {
  const changes = { creates: [], updates: [], skips: [], conflicts: [] };
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    throw new Error("Expected a JSON object keyed by source path");
  }
  const remaining = new Set(Object.keys(snapshot));
  function planCollection(items, versions) {
    const ids = new Set();
    for (const { path, sha256 } of items) {
      if (!remaining.delete(path)) {
        changes.creates.push(path);
        continue;
      }
      const entry = snapshot[path] ?? {};
      const { id, importedSha256, importedVersion } = entry;
      const currentVersion = versions ? versions.get(id) : entry.currentVersion;
      if (versions && !currentVersion) {
        throw new Error(`Missing CMS mapping for ${path}`);
      }
      if (
        ![id, importedSha256, importedVersion, currentVersion].every(
          (value) => typeof value === "string" && value.trim(),
        ) ||
        !/^[a-f0-9]{64}$/.test(importedSha256)
      ) {
        throw new Error(`Invalid snapshot entry for ${path}`);
      }
      if (ids.has(id)) throw new Error(`Duplicate CMS mapping for ${path}`);
      ids.add(id);
      if (items === uploads)
        for (const previous of entry.previous ?? []) {
          if (
            !previous?.id ||
            typeof previous.id !== "string" ||
            typeof previous.importedVersion !== "string" ||
            !previous.importedVersion.trim() ||
            !/^[a-f0-9]{64}$/.test(previous.importedSha256) ||
            ids.has(previous.id) ||
            (versions && !versions.has(previous.id))
          )
            throw Error("Invalid retained upload for " + path);
          ids.add(previous.id);
          const retainedVersion = versions
            ? versions.get(previous.id)
            : previous.currentVersion;
          if (retainedVersion && retainedVersion !== previous.importedVersion)
            changes.conflicts.push({
              path,
              id: previous.id,
              importedVersion: previous.importedVersion,
              currentVersion: retainedVersion,
            });
        }
      if (currentVersion !== importedVersion) {
        changes.conflicts.push({ path, id, importedVersion, currentVersion });
      } else if (sha256 === importedSha256) {
        changes.skips.push({ path, id });
      } else {
        changes.updates.push({ path, id });
      }
    }
    if (versions && ids.size !== versions.size) {
      throw new Error(
        "Unmapped CMS content. Supply a complete --snapshot to avoid duplicate creates.",
      );
    }
  }

  planCollection(pages, live?.records);
  planCollection(uploads, live?.uploads);
  if (remaining.size) {
    throw new Error(
      `Unknown source paths in snapshot: ${[...remaining].join(", ")}`,
    );
  }
  return changes;
}

function quota(projected, limit) {
  return { projected, limit, exceeds: projected > limit };
}

function estimateUsage(pages, uploads, migrationCount = 0) {
  const bytes = uploads.reduce((sum, item) => sum + item.bytes, 0);
  // https://www.datocms.com/pricing (Free plan). Use decimal MB and GB.
  const monthlyLimitBytes = 10_000_000_000;
  return {
    records: quota(pages.length + migrationCount, 300),
    storageBytes: quota(bytes, 200_000_000),
    bandwidth: {
      bytesPerUncachedAssetFetch: bytes,
      monthlyLimitBytes,
      maxMonthlyAssetTransfers: bytes
        ? Math.floor(monthlyLimitBytes / bytes)
        : null,
    },
    verifyAfterConversion: [
      "Check each record against 1 MB, 1,000 blocks and five nesting levels.",
      "Verify actual record counts and storage including generated thumbnails.",
      "Measure monthly traffic including API responses, build frequency and cache reuse.",
      "Check monthly API calls against 25,000 CMA and 100,000 CDA requests.",
    ],
  };
}

export function report(archive, snapshot, live = undefined) {
  const { pages, uploads, stylesheet } = archive;
  const items = [...pages, ...uploads];
  const counts = {
    index: 0,
    year: 0,
    article: 0,
    image: 0,
    document: 0,
    favicon: 0,
  };
  for (const item of items) counts[item.kind] = (counts[item.kind] ?? 0) + 1;
  const references = [...pages, stylesheet].flatMap((page) => page.references);
  counts.backgrounds = new Set(
    stylesheet.references
      .filter((r) => r.targetKind === "image")
      .map((r) => r.path),
  ).size;
  counts.external = references.filter((r) => r.status === "external").length;
  counts.downloads = references.filter((r) => r.kind === "download").length;
  counts.linkedImages = references.filter((r) => r.destination).length;
  const { repairs, unresolved } = checkReferences(archive);
  const missing = [...repairs, ...unresolved];
  counts.missingImages = missing.filter(
    (r) => r.kind === "image" || r.kind === "background",
  ).length;
  counts.missingLinks = missing.length - counts.missingImages;
  return {
    mode: "dry-run",
    destination: snapshot === undefined ? "assumed empty" : "local snapshot",
    counts,
    changes: planChanges(archive, snapshot, live),
    repairs,
    unresolved,
    freePlan: estimateUsage(pages, uploads, live?.migrations?.size),
    ...archive,
  };
}
