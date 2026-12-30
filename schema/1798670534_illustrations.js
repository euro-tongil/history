"use strict";

/** @param client { import("@datocms/cma-client-node").Client } */
module.exports = async (client) => {
  const picture = await client.itemTypes.find("picture_block");
  const year = await client.fields.find("year_page::body");
  const article = await client.fields.find("article_page::body");
  if (
    year.field_type !== "structured_text" ||
    article.field_type !== "structured_text"
  )
    throw new Error("Expected Structured Text bodies");
  const ids = [];
  for (const [api_key, name, label, hint] of [
    [
      "gallery_block",
      "Image gallery",
      "Gallery caption",
      "Add an optional caption beside the thumbnails.",
    ],
    [
      "image_with_text_block",
      "Image with text",
      "Text",
      "Enter the passage that belongs beside this image.",
    ],
    [
      "banner_block",
      "Banner",
      "Caption and headings",
      "Add captions, links and headings below the images in reading order.",
    ],
  ]) {
    const model = await client.itemTypes.create({
      api_key,
      name,
      modular_block: true,
    });
    ids.push(model.id);
    const single = api_key === "image_with_text_block";
    await client.fields.create(model.id, {
      api_key: "pictures",
      label: single ? "Image" : "Images",
      field_type: "rich_text",
      hint: single
        ? "Choose one image."
        : "Drag images into reading order. Set each link on its image.",
      validators: {
        rich_text_blocks: { item_types: [picture.id] },
        size: single ? { min: 1, max: 1 } : { min: 1 },
      },
    });
    await client.fields.create(model.id, {
      api_key: "description",
      label,
      hint,
      field_type: "structured_text",
      appearance: year.appearance,
      validators: {
        structured_text_blocks: { item_types: [] },
        structured_text_links: { item_types: [] },
        ...(single && { required: {} }),
      },
    });
  }
  for (const body of [year, article]) {
    const { validators } = body;
    await client.fields.update(body.id, {
      validators: {
        ...validators,
        structured_text_blocks: {
          item_types: [...validators.structured_text_blocks.item_types, ...ids],
        },
      },
    });
  }
};
