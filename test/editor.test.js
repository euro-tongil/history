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
