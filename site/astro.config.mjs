import { defineConfig } from "astro/config";
import { copyFile, mkdir } from "node:fs/promises";

export default defineConfig({
  base: "/history/",
  output: "static",
  build: { format: "file" },
  integrations: [
    {
      name: "archive-styles",
      hooks: {
        "astro:build:done": async ({ dir }) => {
          for (const file of [
            "styles.css",
            "assets/ffwp2.ico",
            "assets/images/bakgrund.jpg",
            "assets/images/marble.jpg",
          ]) {
            const target = new URL(file, dir);
            await mkdir(new URL(".", target), { recursive: true });
            await copyFile(new URL("../" + file, import.meta.url), target);
          }
        },
      },
    },
  ],
});
