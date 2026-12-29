"use strict";

/** @param client { import("@datocms/cma-client-node").Client } */
module.exports = async (client) => {
  const { colors, sizes, alignments } = await import("../formatting.js");
  const packageName = "datocms-plugin-custom-text-styles";
  const customMarks = [...colors, ...sizes].map(
    ([slug, title, value], index) => {
      const color = value.startsWith("#");
      return {
        slug,
        title,
        css: color ? `color: ${value};` : `font-size: ${value};`,
        icon: color
          ? { label: "Palette", value: "palette" }
          : { label: "Text Height", value: "text-height" },
        keyboardShortcut: `alt+shift+${index < 9 ? index + 1 : index === 9 ? "0" : "s"}`,
        isOpen: false,
      };
    },
  );
  const customStyles = alignments.map(([slug, title, value]) => ({
    slug,
    title,
    css: `text-align: ${value};`,
    nodes: [
      { label: "Paragraph", value: "paragraph" },
      { label: "Heading", value: "heading" },
    ],
    isOpen: false,
  }));
  const parameters = { customMarks, customStyles };
  const existing = (await client.plugins.list()).find(
    (plugin) => plugin.package_name === packageName,
  );
  if (!existing || Object.keys(existing.parameters ?? {}).length === 0) {
    const plugin =
      existing ??
      (await client.plugins.create({
        package_name: packageName,
        package_version: "2.0.0",
      }));
    await client.plugins.update(plugin.id, { parameters });
  } else {
    const { isDeepStrictEqual } = await import("node:util");
    if (!isDeepStrictEqual(existing.parameters, parameters))
      throw new Error(
        "Review existing Custom Text Styles settings before migration",
      );
  }
  await client.fields.update("year_page::body", {
    hint: "Skriv händelser i ordning. Årtalet läggs till som rubrik. Textfärg – markera ett ord och välj en färg i verktygsfältet. Klicka på den aktiva färgen för att ta bort den innan du väljer en ny. Gör likadant för textstorlek.",
  });
};
