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

if (
  process.argv.length !== 3 ||
  !["--dry-run", "--build"].includes(process.argv[2])
)
  throw new Error("Usage: node migration/articles.js --dry-run | --build");

function child(node, tag) {
  const match = node.childNodes.find((n) => n.tagName === tag);
  if (!match) throw new Error("Missing " + tag);
  return match;
}

// Limit this pilot to chapter seven's contents entries and opening text.
function excerpt(filename) {
  const html = child(parse(readFileSync("pages/" + filename, "utf8")), "html");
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
  } else {
    nodes = main.childNodes.slice(
      0,
      main.childNodes.indexOf(child(main, "hr")) + 1,
    );
  }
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
const unresolved = articleReferences(articles);
if (process.argv[2] === "--build") {
  const { buildPreview } = await import("./article-preview.js");
  await buildPreview(articles);
} else console.log(JSON.stringify({ articles, unresolved }));
