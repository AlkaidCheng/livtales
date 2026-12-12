// Sketch coordinates use the harbour as a local origin. All points come from the same catalogue as the list.
const point = (venue) => ({
  x: 769 + (venue.lon - 114.17) * 2360,
  y: 644 - (venue.lat - 22.3) * 2550,
});
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const radius = 56;
const limit = 14;

// A single pin points to its location. A count sits over the centre of its group.
const pinLift = (group) => (group.venues.length === 1 ? 17 : 0);

function tooClose(a, b, scale) {
  const dx = (a.x - b.x) * scale;
  if (Math.abs(dx) >= radius) return false;
  const dy = (a.y - b.y) * scale;
  const displayedDy = dy - pinLift(a) + pinLift(b);
  return Math.hypot(dx, dy) < radius || Math.hypot(dx, displayedDy) < radius;
}

export function groupPoints(items, scale) {
  const groups = items.map((venue) => ({ ...point(venue), venues: [venue] }));
  // A merge moves the centre and can bring earlier neighbours within range.
  // Recheck before clipping so panning alone keeps the same groups.
  let merged;
  do {
    merged = false;
    for (const [i, group] of groups.entries()) {
      for (let j = i + 1; j < groups.length; j++) {
        const next = groups[j];
        if (!tooClose(group, next, scale)) continue;
        const weight =
          next.venues.length / (group.venues.length + next.venues.length);
        group.x += (next.x - group.x) * weight;
        group.y += (next.y - group.y) * weight;
        group.venues.push(...next.venues);
        groups.splice(j--, 1);
        merged = true;
      }
    }
  } while (merged);
  return groups;
}

export function mountMap(
  root,
  venues,
  { t, name, open, numbered = false, offset = 0, initial, onMove },
) {
  const box = root.querySelector(".viewport");
  box.append(document.getElementById("chart").content.cloneNode(true));
  const svg = box.querySelector("svg");
  const pins = box.querySelector(".pins");
  const labels = box.querySelector(".regions");
  const selection = root.querySelector(".members");
  const only = venues.length === 1;
  const zoom = root.querySelector("output");
  const points = venues.map(point);
  const placeLabels = [
    ["Kowloon", 780, 550],
    ["Hong Kong Island", 840, 748],
    ["New Territories", 610, 300],
    ["Lantau", 235, 655],
    ["Lamma", 650, 839],
    ["Victoria Harbour", 626, 665],
    ["Sai Kung", 1032, 400],
    ["Tolo Harbour", 916, 320],
    ["Tuen Mun", 242, 394],
    ["Yuen Long", 392, 247],
    ["Tai Po", 741, 270],
    ["Tsing Yi", 599, 528],
  ];
  let width,
    height,
    scaleMin,
    camera = initial,
    frame;
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  const center = (x, y, k, auto = false) => {
    const z = clamp(k, scaleMin, limit);
    const halfW = width / z / 2,
      halfH = height / z / 2;
    camera = {
      x: clamp(x, Math.min(halfW, 630), Math.max(1260 - halfW, 630)),
      y: clamp(y, Math.min(halfH, 460), Math.max(920 - halfH, 460)),
      k: z,
      auto,
    };
    onMove?.(camera);
    update();
  };
  const clear = () => {
    selection.replaceChildren();
    selection.hidden = true;
  };
  function fit() {
    clear();
    if (!points.length) return center(770, 600, 1, true);
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys);
    const k = Math.min(
      only ? 1.85 : 2.7,
      (width - 90) / Math.max(x1 - x0, 1),
      (height - 104) / Math.max(y1 - y0, 1),
    );
    center((x0 + x1) / 2, (y0 + y1) / 2 - 6 / k, k, true);
  }
  function resize() {
    width = box.clientWidth;
    height = box.clientHeight;
    if (!width || !height) return;
    scaleMin = Math.min(width / 1260, height / 920);
    if (!camera || camera.auto) fit();
    else center(camera.x, camera.y, camera.k);
  }
  const screen = (p) => ({
    x: width / 2 + (p.x - camera.x) * camera.k,
    y: height / 2 + (p.y - camera.y) * camera.k,
  });
  function expand(group) {
    const maxDistance = Math.max(
      ...group.venues.map((v) => gap(group, point(v))),
    );
    center(
      group.x,
      group.y,
      Math.max(camera.k * 1.7, 35 / Math.max(maxDistance, 1)),
    );
    clear();
    const close = document.createElement("button");
    close.textContent = "×";
    close.setAttribute("aria-label", t("Close"));
    close.onclick = () => {
      clear();
      box.focus({ preventScroll: true });
    };
    selection.append(close);
    for (const v of group.venues) {
      const item = document.createElement("button");
      item.textContent = name(v);
      item.onclick = () => open(v);
      selection.append(item);
    }
    selection.hidden = false;
    selection.scrollTop = 0;
    box.focus({ preventScroll: true });
  }
  function draw() {
    if (!box.isConnected || !camera) return;
    const { x, y, k } = camera;
    svg.setAttribute(
      "viewBox",
      [x - width / 2 / k, y - height / 2 / k, width / k, height / k].join(" "),
    );
    zoom.textContent = `${(k / scaleMin).toFixed(1)}×`;
    root.querySelector("[data-zoom=out]").disabled = k <= scaleMin + 0.001;
    root.querySelector("[data-zoom=in]").disabled = k >= limit - 0.001;
    // Keep numbered pins, leaders and labels clear of the map controls.
    const occupied = [
      { x: width - 34, y: 78, w: 54, h: 144 },
      { x: 88, y: height - 26, w: 164, h: 38 },
    ];
    const groups = numbered
      ? venues.map((v) => ({ ...point(v), venues: [v] }))
      : groupPoints(venues, k);
    let count = 0;
    const keys = new Set();
    const used = (x, y, w, h) =>
      occupied.some(
        (a) =>
          Math.abs(a.x - x) < (a.w + w) / 2 &&
          Math.abs(a.y - y) < (a.h + h) / 2,
      );
    const positions = [];
    for (const [index, group] of groups.entries()) {
      const p = screen(group);
      if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) continue;
      let px = p.x,
        py = p.y;
      const key = group.venues.map((v) => v.id).join(" ");
      const multiple = group.venues.length > 1;
      const first = group.venues[0];
      let marker = Array.from(pins.children).find(
        (el) => el.dataset.ids === key,
      );
      if (!marker) {
        marker = document.createElement("button");
        marker.dataset.ids = key;
        marker.className = `pin ${numbered ? "number" : multiple ? "group" : "spot"}`;
        marker.setAttribute(
          "aria-label",
          multiple ? `${group.venues.length} ${t("venues")}` : name(first),
        );
        marker.title = group.venues.map(name).join(" · ");
        if (numbered || multiple)
          marker.textContent = numbered
            ? index + 1 + offset
            : group.venues.length;
        else {
          marker.innerHTML =
            '<svg viewBox="0 0 36 44" aria-hidden="true"><path d="M18 42C15 38 3 27 3 17a15 15 0 0 1 30 0c0 10-12 21-15 25Z" fill="#f4e5ea" stroke="#814361" stroke-width="2"/><circle cx="18" cy="17" r="5" fill="#814361"/></svg>';
        }
        marker.onclick = () => (multiple ? expand(group) : open(first));
        pins.append(marker);
      }
      keys.add(key);
      count += group.venues.length;
      if (numbered) {
        for (let n = 0; n < 625; n++) {
          const d = 35 + 8 * Math.sqrt(n) * 1.5,
            theta = n * 2.4 + index;
          const a = p.x + d * Math.cos(theta),
            b = p.y + d * Math.sin(theta);
          if (
            a < 24 ||
            b < 24 ||
            a > width - 24 ||
            b > height - 24 ||
            used(a, b, 45, 45)
          )
            continue;
          px = a;
          py = b;
          break;
        }
      } else py -= pinLift(group);
      marker.style.left = `${px}px`;
      marker.style.top = `${py}px`;
      occupied.push({ x: px, y: py, w: 48, h: 48 });
      positions.push({ px, py, p, multiple, first, marker });
    }
    for (const node of [...pins.children])
      if (!keys.has(node.dataset.ids)) node.remove();
    labels.replaceChildren();
    function label(text, a, b, css) {
      const el = document.createElement("span");
      el.textContent = text;
      el.className = css;
      labels.append(el);
      const w = el.offsetWidth,
        h = el.offsetHeight;
      const offsets =
        css === "area-name"
          ? [[0, 0]]
          : [
              [24 + w / 2, 0],
              [-24 - w / 2, 0],
              [0, -26 - h / 2],
              [0, 25 + h / 2],
            ];
      for (const [dx, dy] of offsets) {
        const cx = a + dx,
          cy = b + dy;
        if (
          cx - w / 2 < 4 ||
          cy - h / 2 < 4 ||
          cx + w / 2 > width - 5 ||
          cy + h / 2 > height - 5 ||
          used(cx, cy, w + 8, h + 6)
        )
          continue;
        el.style.left = `${cx}px`;
        el.style.top = `${cy}px`;
        occupied.push({ x: cx, y: cy, w, h });
        return;
      }
      el.remove();
    }
    for (const { px, py, p, multiple, first } of positions) {
      if (numbered) {
        const leader = document.createElement("i");
        Object.assign(leader.style, {
          left: `${p.x}px`,
          top: `${p.y}px`,
          width: `${Math.hypot(px - p.x, py - p.y)}px`,
          transform: `rotate(${Math.atan2(py - p.y, px - p.x)}rad)`,
        });
        labels.append(leader);
      } else if (!multiple) label(name(first), px, py, "pin-label");
    }
    const placeList =
      k > 2
        ? [
            ...new Map(
              venues.map((v) => [
                v.area,
                [v.area, point(v).x, point(v).y + 14],
              ]),
            ).values(),
            ...placeLabels,
          ]
        : placeLabels;
    for (const [area, lng, lat] of placeList) {
      const pos = screen({ x: lng, y: lat });
      if (pos.x < 0 || pos.x > width || pos.y < 0 || pos.y > height) continue;
      label(t(area), pos.x, pos.y, "area-name");
    }
    root.querySelector(".count").textContent =
      `${count} / ${venues.length} ${t("in view")}`;
  }

  function move(factor, anchor, target = anchor) {
    const k = clamp(camera.k * factor, scaleMin, limit);
    clear();
    center(
      camera.x + (anchor.x - width / 2) / camera.k - (target.x - width / 2) / k,
      camera.y +
        (anchor.y - height / 2) / camera.k -
        (target.y - height / 2) / k,
      k,
    );
  }
  const step = (f) => move(f, { x: width / 2, y: height / 2 });
  root.querySelector("[data-zoom=in]").onclick = () => step(1.6);
  root.querySelector("[data-zoom=out]").onclick = () => step(0.625);
  root.querySelector("[data-zoom=fit]").onclick = fit;
  const fingers = new Map();
  let origin,
    dragged = false;
  const local = (e) => {
    const rect = box.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  box.onpointerdown = (e) => {
    if (e.button !== 0 || fingers.size >= 2) return;
    const p = local(e);
    if (!fingers.size) {
      dragged = false;
      origin = p;
    } else dragged = true;
    fingers.set(e.pointerId, p);
    (e.target.closest("button") || box).setPointerCapture(e.pointerId);
  };
  box.onpointermove = (e) => {
    if (!fingers.has(e.pointerId)) return;
    const p = local(e);
    if (!dragged && gap(p, origin) < 5) return;
    dragged = true;
    const before = [...fingers.values()];
    fingers.set(e.pointerId, p);
    const after = [...fingers.values()];
    if (before.length === 2)
      move(
        gap(...after) / Math.max(1, gap(...before)),
        middle(...before),
        middle(...after),
      );
    else move(1, before[0], p);
  };
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    box.addEventListener(event, (e) => fingers.delete(e.pointerId));
  box.addEventListener(
    "click",
    (e) => {
      if (dragged && e.detail) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  box.onwheel = (e) => {
    if (!e.deltaY) return;
    const factor = Math.exp(
      -e.deltaY * (e.ctrlKey ? 0.01 : e.deltaMode === 1 ? 0.05 : 0.003),
    );
    if (!e.ctrlKey && clamp(camera.k * factor, scaleMin, limit) === camera.k)
      return;
    e.preventDefault();
    move(factor, local(e));
  };
  box.ondblclick = (e) => {
    if (!e.target.closest("button")) move(1.65, local(e));
  };
  box.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrows = {
      ArrowLeft: [45, 0],
      ArrowRight: [-45, 0],
      ArrowUp: [0, 45],
      ArrowDown: [0, -45],
    };
    if (Object.hasOwn(arrows, e.key)) {
      const [x, y] = arrows[e.key];
      move(1, { x: 0, y: 0 }, { x, y });
    } else if (e.key === "+" || e.key === "=") step(1.6);
    else if (e.key === "-") step(0.625);
    else if (e.key === "Home") fit();
    else if (e.key === "Escape") clear();
    else return;
    e.preventDefault();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(box);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}
