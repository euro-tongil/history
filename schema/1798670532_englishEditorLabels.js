"use strict";

/** @param client { import("@datocms/cma-client-node").Client } */
module.exports = async (client) => {
  const { colors, sizes, alignments } = await import("../formatting.js");
  const titles = new Map([...colors, ...sizes, ...alignments]);
  const plugin = (await client.plugins.list()).find(
    (p) => p.package_name === "datocms-plugin-custom-text-styles",
  );
  const parameters = structuredClone(plugin.parameters);
  for (const style of [...parameters.customMarks, ...parameters.customStyles]) {
    if (titles.has(style.slug)) style.title = titles.get(style.slug);
  }

  // Keep the full validators and editor configuration when changing nested text.
  async function format(key, description) {
    const { validators } = await client.fields.find(key);
    validators.format.description = description;
    return validators;
  }

  async function choices(key, labels) {
    const { appearance } = await client.fields.find(key);
    for (const option of appearance.parameters.options) {
      if (Object.hasOwn(labels, option.value))
        option.label = labels[option.value];
    }
    return appearance;
  }

  const fields = {
    "year_page::year": {
      label: "Year",
      hint: "Enter a four-digit year, such as 1944. It becomes the page heading and part of the URL.",
      validators: await format("year_page::year", "Enter a four-digit year."),
    },
    "year_page::featured": {
      label: "Featured year",
      hint: "Keep this year highlighted in the index as newer years appear.",
    },
    "year_page::body": {
      label: "Body",
      hint: "Enter events in reading order. The year appears automatically as the heading. Select text to apply a color or font size. Click the active button to clear it before choosing another.",
    },
    "picture_block::original": {
      label: "Original",
      hint: "Enter alternative text and use the image title for the caption.",
    },
    "picture_block::thumbnail": {
      label: "Legacy thumbnail",
      hint: "Leave blank for new images. Thumbnails are generated automatically.",
    },
    "picture_block::display_width": {
      label: "Width in pixels",
      hint: "Leave blank to use the original width. With Enlarge selected, the default width is capped at 320 pixels.",
    },
    "picture_block::alignment": {
      label: "Alignment",
      appearance: await choices("picture_block::alignment", {
        left: "Left",
        center: "Center",
        right: "Right",
      }),
    },
    "picture_block::framed": { label: "Show border" },
    "picture_block::destination": {
      label: "On click",
      appearance: await choices("picture_block::destination", {
        none: "No link",
        enlarge: "Enlarge",
        external: "External link",
      }),
    },
    "picture_block::external_url": {
      label: "External link",
      hint: "Enter the full URL when you select External link.",
      validators: await format(
        "picture_block::external_url",
        "Enter a URL starting with http:// or https://.",
      ),
    },
    "document_block::attachment": {
      label: "Document",
      hint: "Use the document title for the link text.",
    },
  };

  const yearPage = await client.itemTypes.update("year_page", {
    name: "Year page",
    hint: "Create one page per year. Save it as a draft until it is ready to publish.",
  });
  for (const entry of await client.menuItems.list()) {
    if (entry.item_type?.id === yearPage.id && entry.label === "År") {
      await client.menuItems.update(entry.id, { label: "Year page" });
    }
  }
  await client.itemTypes.update("picture_block", { name: "Image" });
  await client.itemTypes.update("document_block", { name: "Document" });
  for (const [key, changes] of Object.entries(fields)) {
    await client.fields.update(key, changes);
  }
  await client.plugins.update(plugin.id, { parameters });
};
