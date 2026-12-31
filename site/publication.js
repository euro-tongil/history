import { createHash } from "node:crypto";

// Only publication changes should start a build. A draft also changes _updatedAt.
const token = process.env.DATOCMS_CDA_PUBLISHED_TOKEN;
if (!token) throw new Error("Missing published read token");
const response = await fetch("https://graphql.datocms.com/", {
  method: "POST",
  headers: {
    authorization: "Bearer " + token,
    "content-type": "application/json",
    "X-Exclude-Invalid": "true",
  },
  body: JSON.stringify({
    query: `query Publication {
    indexPage { id _publishedAt }
    allYearPages(first: 300, orderBy: [year_ASC]) { id _publishedAt }
    allArticlePages(first: 300, orderBy: [filename_ASC]) { id _publishedAt }
  }`,
  }),
});
if (!response.ok)
  throw new Error("Publication check failed: HTTP " + response.status);
const bytes = await response.bytes();
const { data, errors } = JSON.parse(new TextDecoder().decode(bytes));
if (errors || !data) throw new Error("Cannot read publication metadata");
console.error("Publication check:", bytes.length, "bytes");
console.log(createHash("sha256").update(JSON.stringify(data)).digest("hex"));
