import { gunzipSync } from "node:zlib";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import {
  readFile,
  mkdir,
  writeFile,
  readdir,
  copyFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");

async function buildPhoto(source, output, name) {
  const input = new URL(name, source);
  await copyFile(input, new URL(name, output));
  const photo = sharp(fileURLToPath(input));
  for (const width of [320, 640]) {
    const preview = name.replace(".webp", `-${width}.webp`);
    await photo
      .clone()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 74 })
      .toFile(fileURLToPath(new URL(preview, output)));
  }
}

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
      entries[url] = name;
    }
  }
  // Bound the number of images decoded at once in the build container.
  const photos = Object.values(entries).values();
  async function worker() {
    for (const name of photos) await buildPhoto(source, output, name);
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return entries;
}
async function mapAssets() {
  const data = await readFile(new URL("data/hong-kong.json.gz", dir));
  const { layers } = JSON.parse(gunzipSync(data).toString());
  return {
    "globalThis.venueMapData": JSON.stringify(data.toString("base64")),
    "globalThis.venueCoast": JSON.stringify(layers.overview),
  };
}
const [document, styles, mapStyles, installStyles, landscape, app] =
  await Promise.all([
    read("index.html"),
    read("guide.css"),
    read("map.css"),
    read("../app/install-suggestion.css"),
    read("harbour.svg"),
    Promise.all([localPhotos(), mapAssets()]).then(([files, map]) =>
      build({
        define: { ...map, "globalThis.venueFiles": JSON.stringify(files) },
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
  .replace(
    "<!--styles-->",
    () => `<style>${styles}\n${mapStyles}\n${installStyles}</style>`,
  )
  .replace("<!--landscape-->", () => landscape)
  .replace(
    "<!--application-->",
    () =>
      `<script>${app.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script>`,
  );
await mkdir(new URL("dist/", dir), { recursive: true });
await writeFile(new URL("dist/index.html", dir), page);
