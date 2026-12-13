// Local metres east and south of HK1980 grid point (835000, 817000).
// The sketch uses the scale at Victoria Harbour with longitude adjusted by latitude.
export function project({ lon, lat }) {
  return {
    x: 559 + (lon - 114.17) * 111320 * Math.cos((lat * Math.PI) / 180),
    y: -896 - (lat - 22.3) * 110740,
  };
}
export const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const hits = (rects, x, y, w, h) =>
  rects.some(
    (b) =>
      Math.abs(x - b.x) < (w + b.w) / 2 && Math.abs(y - b.y) < (h + b.h) / 2,
  );
const footprint = (n, mode) => {
  if (mode === "numbered") return [44, 44];
  if (mode === "photos") return [72, 72];
  if (mode === "prices")
    return [n > 99 ? 125 : n > 9 ? 116 : n > 1 ? 108 : 90, 44];
  return n > 1 ? [54, 54] : [44, 44];
};
function merge(a, b) {
  const w = b.venues.length / (a.venues.length + b.venues.length);
  a.x += (b.x - a.x) * w;
  a.y += (b.y - a.y) * w;
  a.venues.push(...b.venues);
}
export function groupPoints(venues, scale, mode = "explore") {
  const groups = venues.map((v) => ({ ...project(v), venues: [v] }));
  if (mode === "numbered") return groups;
  // Moving a centre can bring two previously separate groups together.
  let changed;
  do {
    changed = false;
    for (const [i, a] of groups.entries()) {
      for (let j = i + 1; j < groups.length; j++) {
        const b = groups[j],
          dx = Math.abs(a.x - b.x) * scale,
          dy = Math.abs(a.y - b.y) * scale;
        const [aw, ah] = footprint(a.venues.length, mode),
          [bw, bh] = footprint(b.venues.length, mode);
        if (dx > (aw + bw) / 2 + 5 || dy > (ah + bh) / 2 + 4) continue;
        merge(a, b);
        groups.splice(j--, 1);
        changed = true;
      }
    }
  } while (changed);
  return groups;
}

function position(anchor, w, h, blocked, width, height) {
  const cx = clamp(anchor[0], w / 2 + 4, width - w / 2 - 4),
    cy = clamp(anchor[1], h / 2 + 4, height - h / 2 - 4);
  // Try points on an expanding spiral. Keep enough room for the controls.
  for (let i = 0; i < 1600; i++) {
    const radius = 7 * Math.sqrt(i),
      angle = i * 2.39996;
    const x = cx + Math.cos(angle) * radius,
      y = cy + Math.sin(angle) * radius;
    if (
      x < w / 2 + 3 ||
      x > width - w / 2 - 3 ||
      y < h / 2 + 3 ||
      y > height - h / 2 - 3 ||
      hits(blocked, x, y, w, h)
    )
      continue;
    return { x, y };
  }
  return null;
}

export function placePins(
  venues,
  { width, height, scale, screen, mode, controls },
) {
  const groups = groupPoints(venues, scale, mode);
  // A screen edge or button can take away the last free spot. Merge the
  // obstructed group with its neighbour, keeping numbered pages one to one.
  retry: for (;;) {
    const occupied = [...controls],
      pins = [];
    for (const g of [...groups].sort(
      (a, b) => b.venues.length - a.venues.length,
    )) {
      const [w, h] = footprint(g.venues.length, mode);
      const anchor = screen(g);
      const point = position(anchor, w, h, occupied, width, height);
      if (
        mode !== "numbered" &&
        groups.length > 1 &&
        (!point || Math.hypot(point.x - anchor[0], point.y - anchor[1]) > 95)
      ) {
        groups.splice(groups.indexOf(g), 1);
        const nearest = groups.reduce((a, b) =>
          distance(a, g) < distance(b, g) ? a : b,
        );
        merge(nearest, g);
        continue retry;
      }
      const { x, y } = point ?? { x: anchor[0], y: anchor[1] };
      occupied.push({ x, y, w, h });
      pins.push({ x, y, anchor, venues: g.venues });
    }
    return { pins, occupied };
  }
}
