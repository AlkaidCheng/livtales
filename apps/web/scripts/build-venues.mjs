import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const dir = new URL("../venues/", import.meta.url);
const read = (name) => readFile(new URL(name, dir), "utf8");
const [document, styles, chart, landscape, app] = await Promise.all([
  read("index.html"),
  read("guide.css"),
  read("hong-kong.svg"),
  read("harbour.svg"),
  build({
    entryPoints: [fileURLToPath(new URL("main.js", dir))],
    bundle: true,
    loader: { ".svg": "text" },
    format: "iife",
    target: "es2022",
    write: false,
    minify: true,
    charset: "utf8",
    legalComments: "none",
  }),
]);
const page = document
  .replace("<!--styles-->", () => `<style>${styles}</style>`)
  .replace("<!--chart-->", () => chart)
  .replace("<!--landscape-->", () => landscape)
  .replace(
    "<!--application-->",
    () =>
      `<script>${app.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>`,
  );
await mkdir(new URL("dist/", dir), { recursive: true });
await writeFile(new URL("dist/index.html", dir), page);
