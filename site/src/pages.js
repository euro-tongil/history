import { layouts } from "./illustrations.js";
import { articleReferences } from "../../references.js";
import { ApiError, executeQuery } from "@datocms/cda-client";

// One request covers the Free plan's 300 records and keeps navigation and
// article text on the same published version.
const bodyFields = (bookmarks = false) => /* GraphQL */ `
  body {
    value
    blocks {
      ...Picture
      ${Object.values(layouts)
        .map(
          ({ type }) => `
        ... on ${type} {
          __typename
          id
          pictures { ...Picture }
          description { value }
        }
      `,
        )
        .join("")}
    }
    inlineBlocks {
      ...Picture
      ${bookmarks ? "... on SectionBlockRecord { __typename id bookmark }" : ""}
      ... on DocumentBlockRecord {
        __typename
        id
        attachment {
          id
          url
          md5
          format
          customData
          title
          filename
        }
      }
    }
  }
`;

const articleQuery = /* GraphQL */ `
  allArticlePages(first: 300) {
    filename
    title
    language
    ${bodyFields(true)}
  }
`;

const query = ({ articles = false, index = false }) => /* GraphQL */ `
  query PublishedPages {
    ${index ? `indexPage { ${bodyFields(true)} }` : ""}
    ${articles ? articleQuery : ""}
    allYearPages(first: 300, orderBy: [year_ASC]) {
      year
      featured
      ${bodyFields()}
    }
  }
  fragment ArchiveImage on ImageFileField {
    id
    url
    md5
    format
    customData
    width
    height
  }
  fragment Picture on PictureBlockRecord {
    __typename
    id
    displayWidth
    alignment
    framed
    destination
    externalUrl
    original {
      ...ArchiveImage
      alt
      title
    }
    thumbnail {
      ...ArchiveImage
    }
  }
`;

function requireBody(body, page) {
  const value = body?.value;
  if (
    value?.schema !== "dast" ||
    value.document?.type !== "root" ||
    !value.document.children?.length
  )
    throw new Error("Missing published content for " + page);
}

/**
 * @typedef {{ schema: string, document: { type: string, children: unknown[] } }} DocumentValue
 * @typedef {{ year: string, featured: boolean, body: { value: DocumentValue } | null }} YearPage
 * @typedef {{ filename: string, title: string, language: string, body: { value: DocumentValue, inlineBlocks?: {bookmark?: string}[] } }} ArticlePage
 * @param {string} token
 * @param {typeof fetch} [fetchFn]
 * @param {{ articles?: boolean, index?: boolean }} [collections]
 */
export async function publishedPages(token, fetchFn = fetch, collections = {}) {
  if (!token) throw new Error("Missing DATOCMS_CDA_PUBLISHED_TOKEN");
  try {
    /** @type {{ allYearPages: YearPage[] | null, allArticlePages?: ArticlePage[], indexPage?: Pick<ArticlePage, 'body'> | null }} */
    const { allYearPages, allArticlePages, indexPage } = await executeQuery(
      query(collections),
      {
        token,
        includeDrafts: false,
        excludeInvalid: true,
        async fetchFn(url, options) {
          const response = await fetchFn(url, options);
          if (process.env.ARCHIVE_TRAFFIC === "1") {
            const bytes = await response.clone().arrayBuffer();
            console.log("Published API response:", bytes.byteLength, "bytes");
          }
          return response;
        },
      },
    );
    if (!allYearPages?.length) throw new Error("No published Year pages");
    const seen = new Set();
    for (const { year, body } of allYearPages) {
      if (
        typeof year !== "string" ||
        !/^[1-9][0-9]{3}$/.test(year) ||
        seen.has(year)
      ) {
        throw new Error("Invalid or duplicate published year");
      }
      requireBody(body, year);
      seen.add(year);
    }
    if (collections.articles && !allArticlePages?.length)
      throw new Error("No published Article pages");
    for (const { filename, title, language, body } of allArticlePages ?? []) {
      if (!/^[a-z0-9][a-z0-9_-]*\.html$/.test(filename) || seen.has(filename))
        throw new Error("Invalid or duplicate article filename");
      seen.add(filename);
      if (!title?.trim() || !language?.trim())
        throw new Error("Missing published metadata for " + filename);
      requireBody(body, filename);
    }
    const unresolved = articleReferences(allArticlePages ?? []);
    if (unresolved.length)
      throw new Error(
        unresolved
          .map(
            ({ from, raw, status }) => from + " → " + raw + " (" + status + ")",
          )
          .join("\n"),
      );
    if (collections.index) requireBody(indexPage?.body, "Index");
    return { indexPage, years: allYearPages, articles: allArticlePages ?? [] };
  } catch (error) {
    // CDA errors also contain the request options, including the private token.
    if (error instanceof ApiError) {
      throw new Error(
        `DatoCMS published query failed (HTTP ${error.response.status}). Check the page schema and CDA permissions.`,
      );
    }
    throw error;
  }
}
