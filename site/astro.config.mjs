import { defineConfig } from "astro/config";
import { copyFile, cp } from "node:fs/promises";
import { basename } from "node:path";

export default defineConfig({
  base: "/history/",
  output: "static",
  build: { format: "file" },
  integrations: [
    {
      name: "archive-assets",
      hooks: {
        "astro:config:setup": ({ config, updateConfig }) => {
          updateConfig({
            vite: {
              define: {
                "import.meta.env.ARCHIVE_OUTPUT": JSON.stringify(
                  config.outDir.href,
                ),
              },
            },
          });
        },
        "astro:build:done": async ({ dir }) => {
          await copyFile(
            new URL("../styles.css", import.meta.url),
            new URL("styles.css", dir),
          );
          // Retain bookmarks to files outside the pilot. Published uploads win.
          await cp(
            new URL("../assets/", import.meta.url),
            new URL("assets/", dir),
            {
              recursive: true,
              force: false,
              filter: (path) => !basename(path).startsWith("."),
            },
          );
        },
      },
    },
  ],
});
