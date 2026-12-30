"use strict";

/** @param client { import("@datocms/cma-client-node").Client } */
module.exports = async (client) => {
  const section = await client.itemTypes.create({
    name: "Section bookmark",
    api_key: "section_block",
    modular_block: true,
  });
  await client.fields.create(section.id, {
    label: "Bookmark",
    api_key: "bookmark",
    field_type: "string",
    hint: "Keep the original bookmark, such as I52, even when changing the heading. Use it only once on this page.",
    validators: {
      required: {},
      format: {
        custom_pattern: "^[^\\s#]+$",
        description: "Leave out spaces and the # sign.",
      },
    },
  });
  const article = await client.itemTypes.create({
    name: "Article page",
    api_key: "article_page",
    draft_mode_active: true,
    draft_saving_active: false,
    hint: "Edit one reading or chapter at a time. Preserve the original language of each passage.",
  });
  await client.fields.create(article.id, {
    label: "Title",
    api_key: "title",
    field_type: "string",
    validators: { required: {} },
  });
  await client.fields.create(article.id, {
    label: "Filename",
    api_key: "filename",
    field_type: "string",
    hint: "Keep the original filename, such as 6t7.html. Changing it breaks existing links.",
    validators: {
      required: {},
      unique: {},
      format: {
        custom_pattern: "^[a-z0-9][a-z0-9_-]*\\.html$",
        description:
          "Use lowercase letters, digits, hyphens or underscores followed by .html.",
      },
    },
  });
  await client.fields.create(article.id, {
    label: "Language",
    api_key: "language",
    field_type: "string",
    default_value: "sv",
    hint: "Enter the main language code, such as sv for Swedish or en for English.",
    validators: {
      required: {},
      format: {
        custom_pattern: "^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$",
        description: "Enter a language code such as sv or en-US.",
      },
    },
  });
  const body = await client.fields.find("year_page::body");
  if (body.field_type !== "structured_text")
    throw new Error("Expected Structured Text for Year page body");
  const { validators, appearance } = body;
  await client.fields.create(article.id, {
    label: "Body",
    api_key: "body",
    field_type: "structured_text",
    appearance,
    hint: "Keep mixed-language passages as written. Place a Section bookmark before the passage and link to it with a relative address such as ./6t7.html#I52.",
    validators: {
      ...validators,
      required: {},
      structured_text_inline_blocks: {
        item_types: [
          ...validators.structured_text_inline_blocks.item_types,
          section.id,
        ],
      },
    },
  });
};
