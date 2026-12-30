"use strict";

/** @returns {Parameters<import("@datocms/cma-client-node").Client["fields"]["create"]>[1]} */
function choice(api_key, label, values) {
  const options = Object.entries(values).map(([value, label]) => ({
    value,
    label,
  }));
  return {
    api_key,
    label,
    field_type: "string",
    default_value: options[0].value,
    validators: { required: {}, enum: { values: Object.keys(values) } },
    appearance: {
      editor: "string_select",
      parameters: { options },
      addons: [],
    },
  };
}

/** @param client { import("@datocms/cma-client-node").Client } */
module.exports = async (client) => {
  const body = await client.fields.find("year_page::body");
  if (body.field_type !== "structured_text")
    throw new Error("Expected Structured Text");
  const picture = await client.itemTypes.create({
    name: "Bild",
    api_key: "picture_block",
    modular_block: true,
  });
  const image = /** @type {const} */ ({
    extension: { predefined_list: "transformable_image" },
  });
  /** @type {Parameters<typeof client.fields.create>[1][]} */
  const fields = [
    {
      api_key: "original",
      label: "Original",
      field_type: "file",
      validators: { required: {}, ...image },
      hint: "Ange alternativtext och skriv bildtext i bildens titelfält.",
    },
    {
      api_key: "thumbnail",
      label: "Äldre miniatyr",
      field_type: "file",
      validators: image,
      hint: "Lämna tomt för nya bilder. Miniatyren skapas automatiskt.",
    },
    {
      api_key: "display_width",
      label: "Bredd i pixlar",
      field_type: "integer",
      validators: { number_range: { min: 1 } },
      hint: "Utan angiven bredd visas bilden i naturlig storlek, högst 320 pixlar bred vid Förstora.",
    },
    choice("alignment", "Placering", {
      left: "Vänster",
      center: "Centrerad",
      right: "Höger",
    }),
    {
      api_key: "framed",
      label: "Visa ram",
      field_type: "boolean",
      default_value: false,
    },
    choice("destination", "Vid klick", {
      none: "Ingen länk",
      enlarge: "Förstora",
      external: "Extern länk",
    }),
    {
      api_key: "external_url",
      label: "Extern länk",
      field_type: "string",
      hint: "Ange hela adressen när du väljer Extern länk.",
      validators: {
        format: {
          custom_pattern: "^https?://[^\\s]+$",
          description: "Ange en webbadress med http eller https.",
        },
      },
    },
  ];
  for (const field of fields) await client.fields.create(picture.id, field);
  const document = await client.itemTypes.create({
    name: "Dokument",
    api_key: "document_block",
    modular_block: true,
  });
  await client.fields.create(document.id, {
    api_key: "attachment",
    label: "Dokument",
    field_type: "file",
    hint: "Ange länktext i dokumentets titelfält.",
    validators: { required: {}, extension: { predefined_list: "document" } },
  });
  const validators = body.validators;
  await client.fields.update(body.id, {
    validators: {
      ...validators,
      structured_text_blocks: {
        item_types: [
          ...validators.structured_text_blocks.item_types,
          picture.id,
        ],
      },
      structured_text_inline_blocks: {
        item_types: [
          ...(validators.structured_text_inline_blocks?.item_types ?? []),
          picture.id,
          document.id,
        ],
      },
    },
  });
};
