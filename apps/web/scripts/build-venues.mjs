import { build } from "esbuild";
import { createHash } from "node:crypto";
import {
  readFile,
  mkdir,
  writeFile,
  readdir,
  copyFile,
} from "node:fs/promises";
import { fileURLToPath } from "node:url";

const dir = new URL("../venues/", import.meta.url);
const read = (name) => readFile(new URL(name, dir), "utf8");
// A clean checkout stays network-independent. A private build can carry
// previously cached, authorised WebP copies alongside the same HTML file.
async function localPhotos() {
  const source = new URL("photos/", dir);
  const output = new URL("dist/photos/", dir);
  const [files, venues, galleries] = await Promise.all([
    readdir(source).catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    }),
    read("data/catalogue.json").then(JSON.parse),
    read("data/galleries.json").then(JSON.parse),
  ]);
  const available = new Set(files);
  const entries = {};
  await mkdir(output, { recursive: true });
  for (const venue of venues) {
    const urls = [
      venue.photo,
      ...venue.rooms.map((room) => room.photo),
      ...(galleries[venue.id] ?? []).map((pic) => pic.url),
    ];
    for (const url of urls) {
      if (!url || entries[url]) continue;
      const name = createHash("sha256").update(url).digest("hex") + ".webp";
      if (!available.has(name)) continue;
      await copyFile(new URL(name, source), new URL(name, output));
      entries[url] = name;
    }
  }
  return entries;
}
const [document, styles, chart, landscape, app] = await Promise.all([
  read("index.html"),
  read("guide.css"),
  read("hong-kong.svg"),
  read("harbour.svg"),
  localPhotos().then((files) =>
    build({
      define: { "globalThis.venueFiles": JSON.stringify(files) },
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
  ),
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
