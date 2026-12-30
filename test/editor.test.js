import media from "../schema/1798667644_yearMedia.js";
import test from "node:test";
import assert from "node:assert/strict";
import configure from "../schema/1798584760_textFormatting.js";
import { buildClient } from "@datocms/cma-client-node";

test("the editor offers the archive palette, sizes and alignment", async () => {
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
      ["Red", "color: #FF0000;"],
      ["Green", "color: #008000;"],
      ["Blue", "color: #0000FF;"],
      ["Magenta", "color: #FF00FF;"],
      ["Leaf green", "color: #348017;"],
      ["Purple", "color: #AA00FF;"],
      ["Wine red", "color: #990066;"],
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

test("the original media migration lets editors insert an image and link a document without losing body validators", async () => {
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

test("English labels preserve stored values, rules and custom styles", async () => {
  const { default: translate } =
    await import("../schema/1798670532_englishEditorLabels.js");
  const fields = {};
  const models = {};
  const plugin = {
    package_name: "datocms-plugin-custom-text-styles",
    parameters: {
      customMarks: [{ slug: "text-red", title: "Röd", css: "color: #FF0000;" }],
      customStyles: [{ slug: "text-left", title: "Vänster" }],
    },
  };
  const menu = { item_type: { id: "year_page" }, label: "År" };
  const client = {
    itemTypes: {
      async update(id, data) {
        models[id] = data.name;
        return { id };
      },
    },
    menuItems: {
      list: async () => [menu],
      update: async (_, data) => Object.assign(menu, data),
    },
    fields: {
      async find(key) {
        if (key.endsWith("::body"))
          return {
            id: key,
            field_type: "structured_text",
            validators: { structured_text_blocks: { item_types: [] } },
          };
        return structuredClone(fields[key]);
      },
      create: async (id, data) => (fields[id + "::" + data.api_key] = data),
      update: async (key, data) => (fields[key] = { ...fields[key], ...data }),
    },
    plugins: {
      list: async () => [plugin],
      update: async (_, data) => Object.assign(plugin, data),
    },
  };
  client.itemTypes.create = async ({ api_key }) => ({ id: api_key });
  const { default: createYear } =
    await import("../schema/1798584759_createYearPage.js");
  await createYear(client);
  await media(client);
  const before = structuredClone(fields);
  await translate(client);
  assert.deepEqual(models, {
    year_page: "Year page",
    picture_block: "Image",
    document_block: "Document",
  });
  assert.equal(menu.label, "Year page");
  assert.deepEqual(
    Object.values(fields).map((field) => field.label),
    [
      "Year",
      "Featured year",
      "Body",
      "Original",
      "Legacy thumbnail",
      "Width in pixels",
      "Alignment",
      "Show border",
      "On click",
      "External link",
      "Document",
    ],
  );
  assert.deepEqual(fields["year_page::year"].validators, {
    required: {},
    unique: {},
    format: {
      custom_pattern: "^[1-9][0-9]{3}$",
      description: "Enter a four-digit year.",
    },
  });
  assert.deepEqual(
    fields["year_page::body"].validators,
    before["year_page::body"].validators,
  );
  assert.deepEqual(
    fields["picture_block::destination"].appearance.parameters.options,
    [
      { value: "none", label: "No link" },
      { value: "enlarge", label: "Enlarge" },
      { value: "external", label: "External link" },
    ],
  );
  assert.deepEqual(plugin.parameters.customMarks, [
    { slug: "text-red", title: "Red", css: "color: #FF0000;" },
  ]);
  assert.equal(plugin.parameters.customStyles[0].title, "Left");
});
