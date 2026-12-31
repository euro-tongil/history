import { readFileSync } from "node:fs";
import { parseFragment } from "parse5";
import { mixedBlocks, markSections, featuredYears } from "./year.js";

if (process.argv[2] !== "--dry-run")
  throw new Error("Usage: node migration/index.js --dry-run");
const main = parseFragment(readFileSync("index.html", "utf8")).childNodes.find(
  (n) => "tagName" in n && n.tagName === "main",
);
if (!main || !("childNodes" in main)) throw new Error("Missing Index");
const [heading, intro] = main.childNodes.filter((n) => "tagName" in n);
const list = intro?.childNodes.find((n) => "tagName" in n);
if (
  heading?.tagName !== "h1" ||
  intro?.tagName !== "div" ||
  list?.tagName !== "p" ||
  !list.childNodes.some(
    (n) =>
      "tagName" in n && n.attrs.some((a) => a.value === "./years/1920.html"),
  )
)
  throw new Error("Missing Index chronology");
main.childNodes = main.childNodes.filter((n) => n !== heading);
intro.childNodes = intro.childNodes.filter((n) => n !== list);
markSections(main);
const children = mixedBlocks(main).filter((n) => n.children?.length !== 0);
console.log(
  JSON.stringify({
    featuredYears,
    filename: "index.html",
    body: { schema: "dast", document: { type: "root", children } },
  }),
);
