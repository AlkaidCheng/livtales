// Optional local cache. Run from apps/web with node scripts/cache-venue-photos.mjs.
// Never part of the build. Keep the photos private and out of source control.
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { BlockList, isIP } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";
import venues from "../venues/data/catalogue.json" with { type: "json" };
import galleries from "../venues/data/galleries.json" with { type: "json" };

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next/package.json"))("sharp");
const directory = new URL("../venues/photos/", import.meta.url);
const maxBytes = 20 * 1024 * 1024;
const maxPixels = 48_000_000;
const timeout = 15_000;
const workers = 4;

// Allow ordinary public DNS names only. Reject a host if even one result is
// local, reserved or otherwise outside public unicast address space.
const excluded = new BlockList();
for (const subnet of [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
]) {
  const [address, bits] = subnet.split("/");
  excluded.addSubnet(address, Number(bits));
}
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
excluded.addSubnet("2001::", 23, "ipv6");
excluded.addSubnet("2001:db8::", 32, "ipv6");
excluded.addSubnet("2002::", 16, "ipv6");
excluded.addSubnet("3fff::", 20, "ipv6");

function publicAddress({ address, family }) {
  return family === 4
    ? !excluded.check(address)
    : globalV6.check(address, "ipv6") && !excluded.check(address, "ipv6");
}

async function publicHost(hostname) {
  if (
    !hostname.includes(".") ||
    isIP(hostname) ||
    hostname.startsWith("[") ||
    /\.(?:localhost|internal|local|home|arpa)\.?$/i.test(hostname)
  )
    return false;
  const addresses = await lookup(hostname, { all: true }).catch(() => []);
  return addresses.length > 0 && addresses.every(publicAddress);
}

async function render(page, url) {
  // A document scoped to the approved origin prevents following a redirect
  // to an unrelated server. No external scripts or other resources are used.
  await page.setContent(`<meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; img-src ${url.origin}">
    <img alt="Venue" referrerpolicy="no-referrer" width="720">`);
  let response;
  page.on("response", (result) => {
    if (result.url() === url.href) response = result;
  });
  const displayed = await page.evaluate(
    async ({ src, timeout }) => {
      const img = document.querySelector("img");
      img.src = src;
      return Promise.race([
        img.decode().then(
          async () => {
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
            return (
              img.complete &&
              img.currentSrc === src &&
              img.naturalWidth >= 120 &&
              img.naturalHeight >= 80 &&
              img.checkVisibility() &&
              img.getBoundingClientRect().height > 0
            );
          },
          () => false,
        ),
        new Promise((resolve) => setTimeout(() => resolve(false), timeout)),
      ]);
    },
    { src: url.href, timeout },
  );
  if (!response) return "unavailable";
  if (!response.ok()) return `HTTP ${response.status()}`;
  if (!displayed) return "not displayed";
  const headers = response.headers();
  if (/\bno-store\b/i.test(headers["cache-control"])) return "no-store";
  if (!/^image\/(?:jpeg|webp|png|avif)(?:;|$)/i.test(headers["content-type"]))
    return "unsupported";
  if (Number(headers["content-length"]) > maxBytes) return "too large";
  // Reuse the successful browser response. Never re-fetch a failed image.
  const bytes = await response.body();
  if (bytes.length > maxBytes) return "too large";
  return sharp(bytes, { limitInputPixels: maxPixels })
    .autoOrient()
    .resize(1220, 1220, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}

const photos = new Set([
  ...venues
    .flatMap((venue) => [venue.photo, ...venue.rooms.map((room) => room.photo)])
    .filter(Boolean),
  ...Object.values(galleries)
    .flat()
    .map((item) => item.url),
]);
const totals = new Map();
let completed = 0;
let bytesWritten = 0;
function count(outcome) {
  totals.set(outcome, (totals.get(outcome) ?? 0) + 1);
  completed++;
  if (completed % 25 === 0 || completed === photos.size) {
    console.log(
      `${completed}/${photos.size} processed, ${totals.get("saved") ?? 0} saved`,
    );
  }
}

await mkdir(directory, { recursive: true });
const cached = new Set(await readdir(directory));
const byHost = new Map();
for (const src of photos) {
  const url = URL.parse(src);
  if (
    url?.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  ) {
    count("excluded URL");
    continue;
  }
  const name = `${createHash("sha256").update(src).digest("hex")}.webp`;
  if (cached.has(name)) {
    count("already cached");
    continue;
  }
  if (!byHost.has(url.hostname)) byHost.set(url.hostname, []);
  byHost.get(url.hostname).push({ url, name });
}

async function processHost(browser, host, items) {
  let skip = (await publicHost(host)) ? null : "unresolved or nonpublic";
  for (const { url, name } of items) {
    if (skip) {
      count(skip);
      continue;
    }
    // One fresh anonymous context per image; never share cookies or sessions.
    const page = await browser.newPage({ serviceWorkers: "block" });
    let result;
    try {
      result = await render(page, url);
    } catch {
      result = "render or conversion error";
    } finally {
      await page.close();
    }
    if (Buffer.isBuffer(result)) {
      await writeFile(new URL(name, directory), result, { flag: "wx" });
      bytesWritten += result.length;
      count("saved");
    } else {
      count(result);
      if (["HTTP 401", "HTTP 403", "HTTP 429", "HTTP 451"].includes(result)) {
        console.warn(`${host}: ${result}, skipping remaining images`);
        skip = "host denied";
      }
    }
    if (!skip && items.length > 1) await delay(250);
  }
}

if (byHost.size) {
  const hosts = [...byHost].sort((a, b) => b[1].length - a[1].length).values();
  const browser = await chromium.launch();
  try {
    await Promise.all(
      Array.from({ length: workers }, async () => {
        for (const [host, items] of hosts)
          await processHost(browser, host, items);
      }),
    );
  } finally {
    await browser.close();
  }
}
console.log(
  Object.fromEntries(totals),
  `${(bytesWritten / 1024 / 1024).toFixed(1)} MiB written`,
);
