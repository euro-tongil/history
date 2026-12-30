import media from "../schema/1798667644_yearMedia.js";
import test from "node:test";
import assert from "node:assert/strict";
import configure from "../schema/1798584760_textFormatting.js";
import { buildClient } from "@datocms/cma-client-node";

test("the editor offers the Swedish archive palette, sizes and alignment", async () => {
  const requests = [];
  const client = buildClient({
    apiToken: "offline",
    async fetchFn(url, { body, method }) {
      if (method === "GET") return Response.json({ data: [] });
      const { data } = JSON.parse(body);
      requests.push(data.attributes);
      return Response.json({
        data: { id: "offline", relationships: {}, ...data },
      });
    },
  });
  await configure(client);
  const [plugin, settings, field] = requests;
  assert.equal(plugin.package_name, "datocms-plugin-custom-text-styles");
  assert.match(field.hint, /Textfärg/);
  const { customMarks, customStyles } = settings.parameters;
  assert.deepEqual(
    customMarks.slice(0, 7).map((mark) => [mark.title, mark.css]),
    [
      ["Röd", "color: #FF0000;"],
      ["Grön", "color: #008000;"],
      ["Blå", "color: #0000FF;"],
      ["Magenta", "color: #FF00FF;"],
      ["Bladgrön", "color: #348017;"],
      ["Lila", "color: #AA00FF;"],
      ["Vinröd", "color: #990066;"],
    ],
  );

  assert.deepEqual(
    customMarks.slice(7).map((m) => m.css),
    [
      "font-size: x-small;",
      "font-size: small;",
      "font-size: large;",
      "font-size: x-large;",
    ],
  );
  assert.deepEqual(
    customStyles.map((m) => m.css),
    ["text-align: left;", "text-align: center;", "text-align: justify;"],
  );
});

test("editors can insert Bild and link a document without losing body validators", async () => {
  const validators = {
    required: {},
    structured_text_blocks: { item_types: [] },
    structured_text_links: { item_types: [] },
  };
  const writes = [];
  const client = buildClient({
    apiToken: "offline",
    async fetchFn(url, { body, method }) {
      if (method === "GET")
        return Response.json({
          data: {
            id: "body",
            type: "field",
            attributes: { validators, field_type: "structured_text" },
            relationships: {},
          },
        });
      const { data } = JSON.parse(body);
      writes.push(data.attributes);
      return Response.json({
        data: { id: data.attributes.api_key, relationships: {}, ...data },
      });
    },
  });
  await media(client);
  assert.deepEqual(writes.at(-1).validators, {
    ...validators,
    structured_text_blocks: { item_types: ["picture_block"] },
    structured_text_inline_blocks: {
      item_types: ["picture_block", "document_block"],
    },
  });
  assert.ok(
    writes.some(
      (f) =>
        f.label === "Original" &&
        f.validators.extension.predefined_list === "transformable_image",
    ),
  );
  assert.ok(
    writes.some(
      (f) =>
        f.label === "Dokument" &&
        f.validators.extension.predefined_list === "document",
    ),
  );
});
