import { readFileSync } from "node:fs";
import { parse } from "parse5";
import { blocks } from "./year.js";
import { anchorNames, articleReferences } from "../references.js";

function markSections(node) {
  const attrs = Object.fromEntries(
    (node.attrs ?? []).map(({ name, value }) => [name, value]),
  );
  node.bookmarks = anchorNames(node.tagName, attrs).map((bookmark) => ({
    type: "inlineBlock",
    item: { bookmark },
  }));
  for (const child of node.childNodes ?? []) markSections(child);
}

const layouts = process.argv[3] === "--layouts";
if (
  process.argv.length !== (layouts ? 4 : 3) ||
  !["--dry-run", "--build"].includes(process.argv[2])
)
  throw new Error(
    "Usage: node migration/articles.js --dry-run | --build [--layouts]",
  );

function child(node, tag) {
  const match = node.childNodes.find((n) => n.tagName === tag);
  if (!match) throw new Error("Missing " + tag);
  return match;
}

function* walk(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* walk(child);
}

// Include the destination of the banner link and the biography bookmark
// at their original passages, in source order.
function illustrations(main) {
  const nodes = [];
  for (const node of walk(main)) {
    if (node.tagName === "table") nodes.push(node);
    if (
      node.parentNode?.tagName === "h2" &&
      node.attrs?.some((a) => a.name === "id" && a.value === "I20")
    )
      nodes.push(node.parentNode);
    if (node.attrs?.some((a) => a.name === "name" && a.value === "Ladykim")) {
      const siblings = node.parentNode.childNodes;
      nodes.push(
        node,
        siblings
          .slice(siblings.indexOf(node) + 1)
          .find((n) => n.tagName === "p"),
      );
    }
  }
  return nodes;
}

function excerpt(filename) {
  const html = child(
    parse(
      readFileSync(
        (filename === "1960.html" ? "years/" : "pages/") + filename,
        "utf8",
      ),
    ),
    "html",
  );
  const language = html.attrs.find((a) => a.name === "lang")?.value;
  const title = child(child(html, "head"), "title").childNodes[0].value;
  const main = child(child(html, "body"), "main");
  let nodes;
  if (filename === "6tindex.html") {
    const list = child(main, "ul");
    const links = list.childNodes
      .filter((n) => n.tagName === "li")
      .flatMap((n) => n.childNodes)
      .filter(
        (n) =>
          n.tagName === "a" &&
          n.attrs.some(
            (a) => a.name === "href" && a.value.startsWith("./6t7.html#"),
          ),
      );
    if (!links.length) throw new Error("Missing chapter links");
    nodes = [
      {
        tagName: "ul",
        childNodes: links.map((link) => ({
          tagName: "li",
          childNodes: [link],
        })),
      },
    ];
  } else if (filename !== "6t7.html") {
    nodes = illustrations(main);
  } else {
    nodes = main.childNodes.slice(
      0,
      main.childNodes.indexOf(child(main, "hr")) + 1,
    );
  }
  if (layouts && filename === "6t7.html") nodes.push(...illustrations(main));
  nodes.forEach(markSections);
  return {
    filename,
    language,
    title,
    body: {
      schema: "dast",
      document: { type: "root", children: blocks(nodes) },
    },
  };
}

const articles = ["6tindex.html", "6t7.html"].map(excerpt);
const years = [];
if (layouts) {
  for (let i = 0; i < 7; i++) articles.push(excerpt("6t" + i + ".html"));
  articles.push(excerpt("hansliv.html"), excerpt("emanuel6.html"));
  years.push({
    year: "1960",
    featured: false,
    body: excerpt("1960.html").body,
  });
}
const unresolved = articleReferences(articles);
if (process.argv[2] === "--build") {
  const { buildPreview } = await import("./article-preview.js");
  await buildPreview(articles, years);
} else
  console.log(
    JSON.stringify({ articles, ...(layouts && { years }), unresolved }),
  );
