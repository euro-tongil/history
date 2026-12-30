const site = new URL("https://euro-tongil.github.io/history/");

export function anchorNames(tag, attrs) {
  const { id, name } = attrs;
  return tag === "a" && name && name !== id
    ? [id, name].filter(Boolean)
    : id
      ? [id]
      : [];
}

// Resolve URLs like a browser, then check exact paths in the inventory.
// This also avoids relying on the host filesystem's case sensitivity.
export function resolve(from, raw, targets) {
  try {
    const url = new URL(raw, new URL(from, site));
    if (url.origin !== site.origin || !url.pathname.startsWith(site.pathname)) {
      return { status: "external" };
    }
    // Three 2016 filenames use a Latin-1 escape for the ö in Malmö.
    const relative = url.pathname.slice(site.pathname.length);
    const path = decodeURIComponent(relative.replaceAll(/%f6/gi, "ö"))
      .normalize("NFC")
      .replace(/(^|\/)$/, "$1index.html");
    const anchor = decodeURIComponent(url.hash.slice(1)) || undefined;
    const target = targets.get(path);
    let status = "ok";
    if (!target) status = "missing-file";
    else if (anchor && target.anchors) {
      const first = target.anchors.indexOf(anchor);
      if (first === -1) status = "missing-anchor";
      else if (first !== target.anchors.lastIndexOf(anchor))
        status = "ambiguous-anchor";
    }
    return { path, anchor, targetKind: target?.kind, status };
  } catch {
    return { status: "invalid-url" };
  }
}

export function* descendants(node) {
  yield node;
  for (const child of node.children ?? []) yield* descendants(child);
}

// Resolve authored URLs only after collecting the targets for every page.
export function articleReferences(articles) {
  const targets = new Map();
  const links = [];
  for (const { filename, body } of articles) {
    const from = "pages/" + filename;
    const inline = new Map(
      body.inlineBlocks?.map((block) => [block.id, block]),
    );
    const anchors = [];
    for (const node of descendants((body.value ?? body).document)) {
      if (node.type === "link") links.push({ from, raw: node.url });
      if (node.type === "block") {
        const item = body.value
          ? body.blocks?.find((b) => b.id === node.item)
          : node.item;
        if (!item) throw new Error("Missing block in " + filename);
        const description = item.description?.value ?? item.description;
        if (description?.document) {
          for (const child of descendants(description.document))
            if (child.type === "link") links.push({ from, raw: child.url });
        }
      }
      if (node.type !== "inlineBlock") continue;
      const item = body.value ? inline.get(node.item) : node.item;
      if (!item) throw new Error("Missing inline block in " + filename);
      if (
        item.bookmark === undefined &&
        item.__typename !== "SectionBlockRecord"
      )
        continue;
      if (
        !item.bookmark ||
        /[\s#]/.test(item.bookmark) ||
        anchors.includes(item.bookmark)
      )
        throw new Error(
          "Invalid or ambiguous bookmark in " + filename + ": " + item.bookmark,
        );
      anchors.push(item.bookmark);
    }
    targets.set(from, { kind: "article", anchors });
  }
  return links
    .map(({ from, raw }) => ({ from, raw, ...resolve(from, raw, targets) }))
    .filter(
      (ref) =>
        ref.status === "invalid-url" ||
        (ref.path?.startsWith("pages/") && ref.status !== "ok"),
    );
}
