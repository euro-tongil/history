import { readFileSync } from "node:fs";
import { parse } from "parse5";
import { blocks } from "./year.js";
import { resolve } from "./inventory.js";

if (process.argv.length !== 3 || process.argv[2] !== "--dry-run")
  throw new Error("Usage: node migration/articles.js --dry-run");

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

function* descendants(node) {
  yield node;
  for (const child of node.children ?? []) yield* descendants(child);
}
const articles = ["6tindex.html", "6t7.html"].map(excerpt);
const targets = new Map();
for (const article of articles) {
  const anchors = [...descendants(article.body.document)]
    .map((n) => n.item?.bookmark)
    .filter(Boolean);
  targets.set("pages/" + article.filename, { kind: "article", anchors });
}
const unresolved = [];
for (const article of articles) {
  const from = "pages/" + article.filename;
  for (const node of descendants(article.body.document)) {
    if (node.type !== "link") continue;
    const ref = resolve(from, node.url, targets);
    if (!["ok", "external"].includes(ref.status))
      unresolved.push({ from, raw: node.url, ...ref });
  }
}
console.log(JSON.stringify({ articles, unresolved }));
