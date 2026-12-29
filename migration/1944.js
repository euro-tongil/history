import { readFileSync } from "node:fs";
import { parseFragment } from "parse5";
import { colors, sizes, alignments } from "../formatting.js";

function attr(node, name) {
  return node.attrs?.find((a) => a.name === name)?.value;
}

function format(node, inherited) {
  const next = { ...inherited };
  const mark = {
    b: "strong",
    strong: "strong",
    i: "emphasis",
    em: "emphasis",
    u: "underline",
  }[node.tagName];
  if (mark) next[mark] = mark;
  const classes = attr(node, "class")?.split(/\s+/) ?? [];
  const color = attr(node, "color")?.toLowerCase();
  const match = colors.find(
    ([id, , hex, legacyName]) =>
      classes.includes(id) ||
      color === hex.toLowerCase() ||
      (color && color === legacyName),
  );
  if (match) next.color = match[0];
  else if (color) throw new Error("Unknown color: " + color);
  const size = sizes.find(
    ([id]) => classes.includes(id) || id === "font-size-" + attr(node, "size"),
  );
  if (size) next.size = size[0];
  const alignment = alignments.find(
    ([id, , align]) =>
      classes.includes(id) ||
      align === attr(node, "align") ||
      (align === "center" &&
        (classes.includes("centered") || node.tagName === "center")),
  );
  if (alignment) next.alignment = alignment[0];
  return next;
}

function inline(nodes, inherited) {
  const result = [];
  for (const node of nodes) {
    const style = format(node, inherited);
    if (node.nodeName === "#text" || node.tagName === "br") {
      const value =
        node.tagName === "br" ? "\n" : node.value.replace(/[ \t\r\n\f]+/g, " ");
      const marks = Object.values(style);
      // DatoCMS coalesces adjacent spans with identical marks on save.
      const last = result.at(-1);
      if (
        last?.type === "span" &&
        JSON.stringify(last.marks ?? []) === JSON.stringify(marks)
      )
        last.value += value;
      else result.push({ type: "span", value, ...(marks.length && { marks }) });
    } else if (node.tagName === "a") {
      const target = attr(node, "target");
      result.push({
        type: "link",
        url: attr(node, "href"),
        ...(target && { meta: [{ id: "target", value: target }] }),
        children: inline(node.childNodes, style),
      });
    } else if (
      ["font", "span", "b", "i", "u", "em", "strong"].includes(node.tagName)
    ) {
      result.push(...inline(node.childNodes, style));
    } else throw new Error("Unsupported inline element: " + node.nodeName);
  }
  return result;
}

function paragraph(nodes, { alignment, ...style }) {
  const children = inline(nodes, style);
  if (children[0]?.type === "span")
    children[0].value = children[0].value.replace(/^ +/, "");
  const last = children.at(-1);
  if (last?.type === "span") last.value = last.value.replace(/ +$/, "");
  return {
    type: "paragraph",
    ...(alignment && { style: alignment }),
    children: children.filter((child) => child.value !== ""),
  };
}

function blocks(nodes, inherited = {}) {
  return nodes.flatMap((node) => {
    if (node.nodeName === "#text" && !node.value.trim()) return [];
    const style = format(node, inherited);
    if (/^h[1-6]$/.test(node.tagName))
      return {
        ...paragraph(node.childNodes, style),
        type: "heading",
        level: Number(node.tagName[1]),
      };
    switch (node.tagName) {
      case "center":
      case "div":
      case "font":
      case "span":
        return blocks(node.childNodes, style);
      case "ul":
      case "ol":
        return {
          type: "list",
          style: node.tagName === "ol" ? "numbered" : "bulleted",
          children: blocks(node.childNodes, style),
        };
      case "li":
        return {
          type: "listItem",
          children: [paragraph(node.childNodes, style)],
        };
      case "p":
        return paragraph(node.childNodes, style);
      case "hr":
        return { type: "thematicBreak" };
      default:
        throw new Error("Unsupported block: " + node.nodeName);
    }
  });
}

function convert(html) {
  const main = parseFragment(html).childNodes.find(
    (node) => "tagName" in node && node.tagName === "main",
  );
  if (!main || !("childNodes" in main)) throw new Error("Missing main");
  const nodes = main.childNodes.filter(
    (node) => !("value" in node) || node.value.trim(),
  );
  if (
    nodes[0] &&
    "tagName" in nodes[0] &&
    nodes[0].tagName === "h2" &&
    nodes[0].childNodes.some(
      (child) => "value" in child && child.value.trim() === "1944",
    )
  )
    nodes.shift();
  return {
    year: "1944",
    featured: false,
    body: {
      schema: "dast",
      document: { type: "root", children: blocks(nodes) },
    },
  };
}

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
);
console.log(JSON.stringify(mode === "--write" ? await saveDraft(page) : page));
