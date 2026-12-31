"use strict";

/** @param client { import("@datocms/cma-client-node").Client } */
module.exports = async (client) => {
  const body = await client.fields.find("article_page::body");
  if (body.field_type !== "structured_text")
    throw new Error("Expected Structured Text for Article body");
  const index = await client.itemTypes.create({
    name: "Index",
    api_key: "index_page",
    singleton: true,
    draft_mode_active: true,
    draft_saving_active: false,
  });
  await client.fields.create(index.id, {
    label: "Body",
    api_key: "body",
    field_type: "structured_text",
    hint: "Edit the introduction, early history, references and links here. The date range and year list update automatically when you publish Year pages.",
    validators: body.validators,
    appearance: body.appearance,
  });
};
