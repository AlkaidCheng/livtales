import { hits } from "./map-layout.js";
const places = [
  [700, 426, "Victoria Harbour", 0.037, 2],
  [180, -3080, "Kowloon", 0, 1],
  [1200, 4000, "Hong Kong Island", 0, 1],
  [-17950, 2900, "Lantau", 0, 1],
  [-5740, -14510, "New Territories", 0, 1],
  [800, -739, "Tsim Sha Tsui", 0.048],
  [75, 1590, "Admiralty", 0.076],
  [-890, 1060, "Central", 0.045],
  [1060, 1480, "Wan Chai", 0.055],
  [2190, 1340, "Causeway Bay", 0.063],
  [2020, -1580, "Hung Hom", 0.053],
  [-455, -1280, "West Kowloon", 0.062],
  [684, -1730, "Jordan", 0.089],
  [530, -3425, "Mong Kok", 0.046],
  [3530, 300, "North Point", 0.047],
  [4250, -2750, "Kai Tak", 0.04],
  [6680, -2130, "Kwun Tong", 0.031],
  [3850, 5780, "Repulse Bay", 0.04],
  [-1250, 4930, "Aberdeen", 0.039],
  [-6520, -6310, "Tsing Yi", 0.018],
  [-5060, -8240, "Tsuen Wan", 0.015],
  [-21210, 110, "Tung Chung", 0.018],
  [-22220, -10730, "Tuen Mun", 0],
  [-14340, -17200, "Yuen Long", 0],
  [2700, -10200, "Sha Tin", 0],
  [2050, -17200, "Tai Po", 0],
  [10800, -9780, "Sai Kung", 0],
  [9700, -1400, "Tseung Kwan O", 0.03],
  [-4800, 10100, "Lamma", 0.015, 1],
  [-2100, 860, "Sheung Wan", 0.07],
  [450, -2580, "Yau Ma Tei", 0.101],
  [1480, -797, "Tsim Sha Tsui East", 0.14],
  [5730, 480, "Taikoo", 0.084],
  [2490, 2500, "Happy Valley", 0.074],
  [2940, -1110, "Whampoa", 0.105],
  [1110, 836, "Exhibition Centre", 0.15],
  [-420, 1690, "Hong Kong Park", 0.18],
  [-2400, 2310, "Victoria Peak", 0.062, 3],
  [750, -923, "Kowloon Park", 0.165, 3],
  [2470, 852, "Victoria Park", 0.14, 3],
  [-2100, 4380, "Pok Fu Lam", 0.075],
  [340, -4680, "Kowloon Tong", 0.062],
];

const paths = new WeakMap();
let data;
// The HTML is also the offline distribution. Decode the detailed layers
// only on first map use and keep the small outline for older browsers.
async function decode() {
  const overview = globalThis.venueCoast;
  if (!globalThis.DecompressionStream) return { overview, land: overview };
  const bytes = Uint8Array.from(atob(globalThis.venueMapData), (char) =>
    char.charCodeAt(0),
  );
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  const { layers } = await new Response(stream).json();
  return layers;
}
export function terrainData() {
  data ??= decode();
  return data;
}

export function drawTerrain(ctx, geo, { width, height, cam, mode, rail, dpr }) {
  function layer(id, fill, stroke, weight, pattern = []) {
    const section = geo[id];
    if (!section) return;
    let cache = paths.get(section);
    if (!cache) {
      cache = new Array(section.length);
      paths.set(section, cache);
    }
    const bundle = new Path2D();
    const dx = (width / 2 + 4) / cam.k,
      dy = (height / 2 + 4) / cam.k;
    for (let i = 0; i < section.length; i++) {
      const [x, y, a, b, d] = section[i];
      if (a < cam.x - dx || x > cam.x + dx || b < cam.y - dy || y > cam.y + dy)
        continue;
      cache[i] ??= new Path2D(d);
      bundle.addPath(cache[i]);
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(bundle);
    }
    if (stroke) {
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight / (cam.k * 4);
      ctx.setLineDash(pattern.map((x) => x / cam.k / 4));
      ctx.stroke(bundle);
      ctx.setLineDash([]);
    }
  }

  const k = cam.k,
    full = k < 0.04,
    deep = k > 0.18;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const water =
    mode === "photos" ? "#e0e3f2" : mode === "prices" ? "#dcebf3" : "#d9eaf4";
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2 - cam.x * k, height / 2 - cam.y * k);
  ctx.scale(4 * k, 4 * k);
  const base = full ? "overview" : "land";
  layer(base, null, "#fafbff72", full ? 4 : 8);
  layer(base, "#f7f4f2", "#a6bfd2", 1.15);
  layer("woods", mode === "prices" ? "#e4e7ee" : "#ebe6f0");
  layer("ridges", null, "#d9d3df", full ? 0.55 : 0.9);
  if (!full) layer("hills", null, "#e3dce6", 0.8);
  layer("lake", water, "#c3d5e2", 0.7);
  if (k > 0.049) layer("lane", null, "#d6ced5", deep ? 3.2 : 1.9);
  if (k > 0.066) layer("lane", null, "#fffefe", deep ? 2.1 : 1.1);
  layer("road", null, "#cdc4ca", full ? 1 : deep ? 4.5 : 3.1);
  layer("road", null, "#fffefd", full ? 0.7 : deep ? 3.65 : 2.35);
  layer("trunk", null, "#d9c4c3", full ? 1.5 : deep ? 5 : 3.8);
  layer("trunk", null, "#f7dace", full ? 1 : deep ? 4 : 2.8);
  layer("air", null, "#c4becb", 1.3);
  if (rail) {
    layer("rail", null, "#a393be", 2.1, [5, 3]);
    layer("station", null, "white", 5.2);
    layer("station", null, "#735b91", 3);
  }
  ctx.restore();
}

export function drawLabels(
  ctx,
  used,
  { width, height, cam, screen, translate },
) {
  const k = cam.k;
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  for (const [a, b, label, min, kind] of places) {
    if (k < min || (kind === 1 && k > 0.146) || (kind === 2 && k > 0.31))
      continue;
    const [x, y] = screen({ x: a, y: b });
    const water = kind === 2,
      large = kind === 1;
    let txt = translate(label);
    const px = water
      ? width < 500
        ? 16
        : 20
      : large
        ? 14
        : kind === 3
          ? 12
          : 13;
    ctx.font = water
      ? "italic " + px + "px Georgia,serif"
      : (large ? "600 " : "550 ") +
        px +
        'px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif';
    if (large) txt = txt.toUpperCase();
    if ("letterSpacing" in ctx)
      ctx.letterSpacing = large ? "2.1px" : water ? "1.5px" : ".4px";
    const w = ctx.measureText(txt).width + 10;
    const offsets = [
      [0, 0],
      [0, 27],
      [0, -27],
      [0, 43],
      [0, -43],
      [24, 18],
      [-24, -18],
      [0, 62],
      [0, -62],
    ];
    if (!kind && k > 0.05)
      offsets.push(
        [-43, -21],
        [43, -21],
        [-60, 6],
        [60, 6],
        [0, -82],
        [-18, -88],
        [18, -88],
        [-76, -14],
        [76, -14],
      );
    for (const [m, n] of offsets) {
      if ((m || n) && k < 0.039 && Math.abs(n) > 30) break;
      if ((Math.abs(n) > 49 || Math.abs(m) > 43) && k < 0.093) continue;
      if (water && Math.abs(n) > 27) continue;
      const u = x + m,
        v = y + n;
      if (
        u < w / 2 + 3 ||
        v < 17 ||
        u > width - w / 2 - 3 ||
        v > height - 17 ||
        hits(used, u, v, w, px + 7)
      )
        continue;
      ctx.strokeStyle = water ? "#e2eef8" : large ? "#faf8f9dc" : "#fdfbfbe0";
      ctx.lineWidth = 3.7;
      ctx.lineJoin = "round";
      ctx.strokeText(txt, u, v);
      ctx.fillStyle = water
        ? "#486e92"
        : kind === 3
          ? "#81708b"
          : large
            ? "#665e75"
            : "#685f6d";
      ctx.fillText(txt, u, v);
      used.push({ x: u, y: v, w, h: px + 8 });
      break;
    }
  }
  ctx.restore();
}
