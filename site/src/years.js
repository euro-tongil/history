import { ApiError, executeQuery } from "@datocms/cda-client";

// One request covers the Free plan's 300 records and keeps navigation and
// article text on the same published version.
const articleQuery = /* GraphQL */ `
    allArticlePages(first: 300) {
      filename
      title
      language
      body {
        value
        blocks {
          ...Picture
        }
        inlineBlocks {
          ...Picture
          ... on SectionBlockRecord { __typename id bookmark }
          ... on DocumentBlockRecord {
            __typename
            id
            attachment {
              id
              url
              format
              customData
              title
              filename
            }
          }
        }
      }
    }
`;

const query = (articles) => /* GraphQL */ `
  query PublishedPages {
    ${articles ? articleQuery : ""}
    allYearPages(first: 300, orderBy: [year_ASC]) {
      year
      featured
      body {
        value
        blocks {
          ...Picture
        }
        inlineBlocks {
          ...Picture
          ... on DocumentBlockRecord {
            __typename
            id
            attachment {
              id
              url
              format
              customData
              title
              filename
            }
          }
        }
      }
    }
  }
  fragment ArchiveImage on ImageFileField {
    id
    url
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

/**
 * @typedef {{ schema: string, document: { type: string, children: unknown[] } }} DocumentValue
 * @typedef {{ year: string, featured: boolean, body: { value: DocumentValue } | null }} YearPage
 * @typedef {{ filename: string, title: string, language: string, body: { value: DocumentValue, inlineBlocks?: {bookmark?: string}[] } }} ArticlePage
 * @param {string} token
 * @param {typeof fetch} [fetchFn]
 */
export async function publishedPages(token, fetchFn = fetch, articles = false) {
  if (!token) throw new Error("Missing DATOCMS_CDA_PUBLISHED_TOKEN");
  try {
    /** @type {{ allYearPages: YearPage[] | null, allArticlePages?: ArticlePage[] }} */
    const { allYearPages, allArticlePages } = await executeQuery(
      query(articles),
      {
        token,
        includeDrafts: false,
        excludeInvalid: true,
        fetchFn,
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
      if (
        body?.value?.schema !== "dast" ||
        body.value.document?.type !== "root" ||
        !body.value.document.children?.length
      ) {
        throw new Error(`Missing published content for ${year}`);
      }
      seen.add(year);
    }
    if (articles && !Array.isArray(allArticlePages))
      throw new Error("Missing published Article pages");
    for (const { filename, title, language, body } of allArticlePages ?? []) {
      if (!/^[a-z0-9][a-z0-9_-]*\.html$/.test(filename) || seen.has(filename))
        throw new Error("Invalid or duplicate article filename");
      seen.add(filename);
      if (
        !title?.trim() ||
        !language?.trim() ||
        body?.value?.schema !== "dast" ||
        body.value.document?.type !== "root" ||
        !body.value.document.children?.length
      )
        throw new Error("Missing published content for " + filename);
      const bookmarks = new Set();
      for (const { bookmark } of body.inlineBlocks ?? []) {
        if (bookmark === undefined) continue;
        if (!bookmark || /[\s#]/.test(bookmark) || bookmarks.has(bookmark))
          throw new Error(
            "Invalid or ambiguous bookmark in " + filename + ": " + bookmark,
          );
        bookmarks.add(bookmark);
      }
    }
    return { years: allYearPages, articles: allArticlePages ?? [] };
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
