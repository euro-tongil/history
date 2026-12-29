"use strict";

/** @param client { import("datocms/lib/cma-client-node").Client } */
module.exports = async (client) => {
  const model = await client.itemTypes.create({
    name: "År",
    api_key: "year_page",
    hint: "Skapa en sida för varje år. Spara som utkast tills sidan är klar att publiceras.",
    draft_mode_active: true,
    // Enforce uniqueness even when the editor saves a draft.
    draft_saving_active: false,
  });

  // DatoCMS supports unique strings but not unique integers.
  const year = await client.fields.create(model.id, {
    label: "År",
    api_key: "year",
    field_type: "string",
    hint: "Ange årtalet, till exempel 1944. Det används som rubrik och i sidans webbadress.",
    validators: {
      required: {},
      unique: {},
      format: {
        custom_pattern: "^[1-9][0-9]{3}$",
        description: "Ange ett fyrsiffrigt årtal.",
      },
    },
  });

  await client.fields.create(model.id, {
    label: "Markerat år",
    api_key: "featured",
    field_type: "boolean",
    default_value: false,
    hint: "Markera året i index även när nyare år publiceras.",
  });

  await client.fields.create(model.id, {
    label: "Innehåll",
    api_key: "body",
    field_type: "structured_text",
    hint: "Skriv händelser med och utan datum i den ordning de ska visas. Årtalet läggs till automatiskt som rubrik.",
    validators: {
      required: {},
      structured_text_blocks: { item_types: [] },
      structured_text_links: { item_types: [] },
    },
    appearance: {
      editor: "structured_text",
      parameters: {
        nodes: ["heading", "link", "list", "thematicBreak"],
        marks: ["strong", "emphasis", "underline"],
      },
      addons: [],
    },
  });

  await client.itemTypes.update(model.id, {
    ordering_field: { type: "field", id: year.id },
    ordering_direction: "asc",
  });
};
