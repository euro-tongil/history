import { anchorNames } from "../references.js";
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
    result.push(...(node.bookmarks ?? []));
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
    } else if (
      node.tagName === "img" ||
      (node.tagName === "a" &&
        node.childNodes.length === 1 &&
        node.childNodes[0].tagName === "img")
    ) {
      const linked = node.tagName === "a";
      const image = linked ? node.childNodes[0] : node;
      const src = attr(image, "src");
      const width = attr(image, "class")?.match(/\bimage-width-(\d+)\b/);
      result.push({
        type: "inlineBlock",
        item: {
          original: linked ? attr(node, "href") : src,
          thumbnail: linked ? src : null,
          alt: attr(image, "alt") ?? null,
          display_width: width ? Number(width[1]) : null,
          framed: /\bimage-border-[1-9]\d*\b/.test(attr(image, "class") ?? ""),
          destination: linked ? "enlarge" : "none",
        },
      });
    } else if (node.tagName === "a") {
      if (attr(node, "href") === undefined) {
        result.push(...inline(node.childNodes, style));
        continue;
      }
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

function paragraph(nodes, { alignment = undefined, ...style }) {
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

export function blocks(nodes, inherited = {}) {
  return nodes.flatMap((node) => {
    const markers = node.bookmarks ?? [];
    const content = block(node, inherited);
    return markers.length
      ? [{ type: "paragraph", children: markers }, ...[content].flat()]
      : content;
  });
}

// Table cells can mix bare inline runs with paragraphs and headings.
export function mixedBlocks(cell) {
  const result = [];
  let run = [];
  function flush() {
    const p = paragraph(run, {});
    if (p.children.length) result.push(p);
    run = [];
  }
  for (const child of cell.childNodes) {
    if (/^(p|h[1-6]|div|ul|ol|hr)$/.test(child.tagName)) {
      flush();
      result.push(...blocks([child]));
    } else run.push(child);
  }
  flush();
  return result;
}

function illustration(table) {
  const elements = (node) => node.childNodes.filter((n) => n.tagName);
  const rows = elements(table)
    .flatMap((group) => elements(group).map(elements))
    .filter((row) => row.length);
  const [first, ...rest] = rows;
  const banner = rest.length > 0;
  const pictures = [];
  const text = [];
  for (const cell of first) {
    for (const p of mixedBlocks(cell)) {
      if (p.children.some((n) => n.type === "inlineBlock")) {
        for (const n of p.children) {
          if (n.type === "span" && !n.value.trim()) continue;
          if (!n.item?.original || text.length)
            throw new Error("Unexpected image placement");
          pictures.push(n.item);
        }
      } else text.push(p);
    }
  }
  text.push(...rest.flat().flatMap(mixedBlocks));
  if (!pictures.length) throw new Error("Expected an illustration");
  if (pictures.length === 1 && !text.length) {
    if (!attr(table, "class")?.includes("bordered-table"))
      throw new Error("Unknown portrait style");
    return { ...pictures[0], alignment: "center", framed: true };
  }
  const model = banner
    ? "banner_block"
    : pictures.length === 1
      ? "image_with_text_block"
      : "gallery_block";
  return {
    model,
    pictures,
    description: text.length
      ? { schema: "dast", document: { type: "root", children: text } }
      : null,
  };
}

function block(node, inherited) {
  if (node.nodeName === "#text" && !node.value.trim()) return [];
  const style = format(node, inherited);
  if (/^h[1-6]$/.test(node.tagName))
    return {
      ...paragraph(node.childNodes, style),
      type: "heading",
      level: Number(node.tagName[1]),
    };
  switch (node.tagName ?? node.nodeName) {
    case "#text":
      return paragraph([node], style);
    case "a":
      if (attr(node, "href") !== undefined)
        throw new Error("Unsupported standalone link");
      return blocks(node.childNodes, style);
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
    case "table":
      return { type: "block", item: illustration(node) };
    case "hr":
      return { type: "thematicBreak" };
    default:
      throw new Error("Unsupported block: " + node.nodeName);
  }
}

// The original Index also bolds 2026 solely because it was the latest year.
export const featuredYears = [
  "1920",
  "1935",
  "1954",
  "1960",
  "1992",
  "2003",
  "2006",
  "2013",
];

export function convert(html, year) {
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
      (child) => "value" in child && child.value.trim() === year,
    )
  )
    nodes.shift();
  return {
    year,
    featured: featuredYears.includes(year),
    body: {
      schema: "dast",
      document: { type: "root", children: blocks(nodes) },
    },
  };
}

export function markSections(node) {
  const attrs = Object.fromEntries(
    (node.attrs ?? []).map(({ name, value }) => [name, value]),
  );
  node.bookmarks = anchorNames(node.tagName, attrs).map((bookmark) => ({
    type: "inlineBlock",
    item: { bookmark },
  }));
  for (const child of node.childNodes ?? []) markSections(child);
}
