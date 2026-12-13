import { clamp, distance, hits, placePins, project } from "./map-layout.js";
import { terrainData, drawTerrain, drawLabels } from "./map-terrain.js";
import { sortMetric, priceMeals } from "./sorting.js";

const pageSize = 8;
const maxZoom = 0.86;
export const mapViews = {
  explore: "Explore",
  photos: "Photos",
  prices: "Prices",
};

export function mapPriceKey(settings) {
  const meal = priceMeals[settings.sort] ?? settings.meal;
  return meal === "ceremony" ? "ceremony" : meal + "Table";
}
// Start Prices with the cheapest matching table. Honour any deliberate choice,
// including a request for Best match, across the guide.
export function mapOrder(settings, state) {
  if (state.mode !== "prices" || state.bestMatch || settings.sort !== "fit")
    return settings;
  return { ...settings, sort: mapPriceKey(settings), direction: "asc" };
}

export function mapRows(rows, settings) {
  const key = mapPriceKey(settings);
  return rows.map((row) => ({
    ...row,
    ...project(row.v),
    id: row.v.id,
    quote: sortMetric(row, key),
  }));
}

export function createMapState({
  mode = "explore",
  rail = false,
  numbered = false,
  bestMatch = false,
} = {}) {
  return { mode, rail, numbered, bestMatch, page: 0, history: [], drawer: 1 };
}

export function mapShell(t, icon, total) {
  const solo = total === undefined;
  const button = (key, symbol, label, content = "") =>
    `<button type="button" data-map="${key}" title="${t(label)}" aria-label="${t(label)}">${icon(symbol)}${content}</button>`;
  return `<section class="atlas ${solo ? "single-map" : ""}">
  <div class="viewport" tabindex="0" role="region" aria-label="${t("Map")}">
   <canvas aria-hidden="true"></canvas>
   <svg viewBox="-12 -4 174 190" class="map-boat" aria-hidden="true"></svg>
   <div class="pins"></div>
   <div class="map-jump">${
     solo
       ? ""
       : button("back", "back", "Previous map view") +
         button(
           "places",
           "pin",
           "Jump to area",
           t("Jump to area") + icon("down"),
         ) +
         `<button type="button" data-click="map-all">${t("All")} ${total}</button>`
   }</div>
   <div class="map-tools"><div>${button("in", "plus", "Zoom in")}${button("out", "minus", "Zoom out")}${button("fit", "target", "Fit all")}</div>${button("rail", "train", "Show MTR lines")}</div>
   <span class="map-scale"></span>
   <button type="button" class="map-credit" data-click="map-info">© HKSAR · DATA.GOV.HK</button>
   <div class="map-hint" hidden aria-hidden="true"></div>
  </div>
  ${
    solo
      ? ""
      : `<aside class="map-panel" aria-label="${t("Venue list")}">
   <button type="button" class="map-grip" data-map="collapse" aria-label="${t("Show full map")}"></button>
   <div class="map-summary"></div>
   <div class="map-cards"></div></aside>`
  }
 </section>`;
}

export function mountMap(root, rows, state, options) {
  const {
    t,
    translate,
    name,
    html,
    icon,
    photo,
    bookmark,
    isSaved,
    preview,
    showAreas,
    sortControl,
    settings,
  } = options;
  const solo = root.classList.contains("single-map");
  const find = (s) => root.querySelector(s);
  const box = find(".viewport"),
    canvas = find("canvas"),
    ctx = canvas.getContext("2d");
  const pins = find(".pins"),
    boat = find(".map-boat"),
    hint = find(".map-hint");
  const cards = find(".map-cards"),
    heading = find(".map-summary");
  const vessel = document
    .getElementById("drawing")
    .content.querySelector(".junk")
    .cloneNode(true);
  vessel.removeAttribute("transform");
  boat.append(vessel);
  const indexed = new Map(rows.map((row) => [row.id, row]));
  const { mode, numbered } = state;
  const style = () => (numbered && !state.scope ? "numbered" : mode);
  const eventPrice = mapPriceKey(settings) === "ceremony";
  const priceUnit = eventPrice ? "per event" : "per table";
  const fmt = (q, compact = false) =>
    q
      ? (compact ? "$" : "HK$") +
        Math.round(q.value).toLocaleString("en-HK") +
        (q.rate.service == null ? "*" : "")
      : t(compact ? "Quote" : "On request");
  const sorted = (items) =>
    items.slice().sort((a, b) => rows.indexOf(a) - rows.indexOf(b));
  const members = (el) =>
    el.dataset.ids.split(" ").map((id) => indexed.get(id));
  const small = () => matchMedia("(max-width: 820px)").matches;
  const canZoom = (direction) =>
    direction === "in" ? state.cam.k < maxZoom : state.cam.k > minZoom;
  const listButton = (act, symbol, label, disabled = false) =>
    `<button type="button" data-map="${act}" aria-label="${t(label)}" ${disabled ? "disabled" : ""}>${icon(symbol)}</button>`;
  let width,
    height,
    dpr,
    minZoom,
    frame,
    dragging = false,
    hoverId,
    lastRows,
    lastHeading;
  const outline = globalThis.venueCoast;
  let geo = { overview: outline, land: outline };
  const limitPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  state.page = Math.min(state.page, limitPage);
  const pool = () =>
    state.scope
      ? rows.filter((row) => state.scope.includes(row.id))
      : numbered
        ? rows.slice(state.page * pageSize, (state.page + 1) * pageSize)
        : rows;
  const screen = (p) => [
    width / 2 + (p.x - state.cam.x) * state.cam.k,
    height / 2 + (p.y - state.cam.y) * state.cam.k,
  ];
  const inView = (p) => {
    const [x, y] = screen(p);
    return x >= 0 && x <= width && y >= 0 && y <= height;
  };
  root.dataset.view = mode;
  root.dataset.drawer = state.drawer;
  find('[data-map="rail"]').setAttribute("aria-pressed", state.rail);
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  function centre(x, y, k) {
    state.cam = {
      x: clamp(x, -33000, 24500),
      y: clamp(y, -26500, 12200),
      k: clamp(k, minZoom, maxZoom),
    };
    schedule();
  }
  function home() {
    centre(
      910,
      190,
      small() ? 0.072 : Math.min(width / 7750, height / 4880, 0.16),
    );
  }
  function fit(list = pool(), max = 0.33) {
    if (!list.length) {
      home();
      return;
    }
    const xs = list.map((v) => v.x),
      ys = list.map((v) => v.y);
    const x = Math.min(...xs),
      y = Math.min(...ys),
      w = Math.max(...xs) - x,
      h = Math.max(...ys) - y;
    const k = Math.max(
      minZoom,
      Math.min(
        max,
        Math.max(100, width - 155) / (w || 1),
        Math.max(100, height - 163) / (h || 1),
      ),
    );
    centre(x + w / 2 - 12 / k, y + h / 2 - 12 / k, k);
  }
  function resize() {
    if (!box.clientWidth || !box.clientHeight) return;
    const resized =
      width && (box.clientWidth !== width || box.clientHeight !== height);
    width = box.clientWidth;
    height = box.clientHeight;
    dpr = Math.min(2, devicePixelRatio);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    minZoom = Math.max(
      0.002,
      Math.min((width - 64) / 53000, (height - 100) / 37000),
    );
    if (!state.cam) {
      if (
        !numbered &&
        !solo &&
        !options.filtered &&
        !state.scope &&
        !state.fitted
      )
        home();
      else fit(pool(), solo ? 0.19 : 0.33);
    } else if (resized && (numbered || state.scope || state.fitted))
      fit(pool(), state.scope ? maxZoom : 0.33);
    else centre(state.cam.x, state.cam.y, state.cam.k);
  }
  function clear() {
    state.history = [];
    state.scope = undefined;
    state.fitted = false;
    hint.hidden = true;
  }
  function select(list) {
    if (!list.length) return;
    if (small()) drawer(1);
    const ids = list.map((v) => v.id);
    if (
      state.scope?.length === ids.length &&
      ids.every((id) => state.scope.includes(id))
    )
      return;
    state.history.push({
      cam: state.cam,
      scope: state.scope,
      scroll: state.scroll,
      fitted: state.fitted,
    });
    state.scope = ids;
    state.scroll = undefined;
    fit(list, list.length === 1 ? 0.29 : maxZoom);
    box.focus({ preventScroll: true });
  }
  function back() {
    const previous = state.history.pop();
    if (previous) {
      Object.assign(state, previous);
      schedule();
    }
  }
  function zoom(f, ax = width / 2, ay = height / 2, bx = ax, by = ay) {
    const cam = state.cam;
    const k = clamp(cam.k * f, minZoom, maxZoom);
    if (k === cam.k && ax === bx && ay === by) return;
    clear();
    centre(
      cam.x + (ax - width / 2) / cam.k - (bx - width / 2) / k,
      cam.y + (ay - height / 2) / cam.k - (by - height / 2) / k,
      k,
    );
  }
  function marker(group, page, index) {
    const list = sorted(group),
      first = list[0],
      count = list.length;
    let label =
      count === 1
        ? name(first.v)
        : count +
          " " +
          translate("venues") +
          " · " +
          [...new Set(list.map((v) => translate(v.v.area)))].join(" · ");
    let content;
    if (style() === "numbered") {
      content = page * pageSize + index + 1;
      label = content + " · " + label;
    } else if (mode === "prices") {
      const cheapest = list.reduce(
        (best, row) =>
          row.quote && (!best || row.quote.value < best.value)
            ? row.quote
            : best,
        null,
      );
      label += " · " + fmt(cheapest) + " " + translate(priceUnit);
      content = (count > 1 ? "<b>" + count + "</b>" : "") + fmt(cheapest, true);
    } else if (mode === "photos") {
      content =
        photo(first.v, undefined, { small: true }) +
        (count > 1 ? "<b>" + count + "</b>" : "");
    } else content = count > 1 ? "<b>" + count + "</b>" : icon("pin");
    const button = document.createElement("button");
    button.type = "button";
    button.className =
      "pin " +
      (style() === "numbered" ? "number" : mode) +
      (count > 1 ? " group" : " spot");
    button.dataset.ids = group.map((v) => v.id).join(" ");
    button.setAttribute("aria-label", label);
    button.innerHTML = content;
    return button;
  }
  function draw() {
    if (!box.isConnected || !width) return;
    hint.hidden = true;
    const { cam } = state;
    const view = {
      width,
      height,
      dpr,
      cam,
      mode,
      rail: state.rail,
      screen,
      translate,
    };
    drawTerrain(ctx, geo, view);
    const scale =
      [25, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
        .filter((n) => n * cam.k < 99)
        .at(-1) ?? 25;
    find(".map-scale").innerHTML =
      `<i style="width:${scale * cam.k}px"></i>${scale >= 1000 ? scale / 1000 + " km" : scale + " m"}`;
    find('[data-map="in"]').disabled = !canZoom("in");
    find('[data-map="out"]').disabled = !canZoom("out");
    if (!solo) find('[data-map="back"]').hidden = !state.history.length;
    const bounds = box.getBoundingClientRect();
    const controls = Array.from(
      root.querySelectorAll(
        ".map-jump button:not([hidden]),.map-tools,.map-scale,.map-credit",
      ),
    )
      .filter((el) => el.offsetWidth)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          x: r.left - bounds.left + r.width / 2,
          y: r.top - bounds.top + r.height / 2,
          w: r.width + 8,
          h: r.height + 8,
        };
      });
    const list = pool(),
      visible = list.filter(inView);
    const layout = placePins(
      visible.map((row) => row.v),
      { width, height, scale: cam.k, screen, mode: style(), controls },
    );
    const old = new Map(
      Array.from(pins.children, (el) => [el.dataset.ids, el]),
    );
    for (const { x, y, anchor, venues } of layout.pins) {
      const group = venues.map((v) => indexed.get(v.id));
      const ids = group.map((row) => row.id).join(" ");
      const number = state.page * pageSize + list.indexOf(group[0]) + 1;
      let el = old.get(ids);
      if (
        el &&
        (el.classList.contains("number") !== (style() === "numbered") ||
          (style() === "numbered" && el.textContent !== String(number)))
      )
        el = null;
      if (el) old.delete(ids);
      else {
        el = marker(group, state.page, list.indexOf(group[0]));
        pins.append(el);
      }
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.classList.toggle(
        "lit",
        group.some((row) => row.id === hoverId),
      );
      el.classList.toggle(
        "starred",
        group.some((row) => isSaved(row.id)),
      );
      if (Math.hypot(x - anchor[0], y - anchor[1]) > 15) {
        ctx.strokeStyle = "#886584a6";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(...anchor);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = "#8b5b7e";
        ctx.beginPath();
        ctx.arc(...anchor, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const el of old.values()) el.remove();
    const [bx, by] = screen({ x: -950, y: -250 }),
      size = clamp(cam.k * 410, 28, 62);
    const show =
      cam.k > 0.044 &&
      cam.k < 0.24 &&
      bx > size &&
      by > size &&
      bx < width - size &&
      by < height - size &&
      !hits(layout.occupied, bx, by, size + 8, size + 12);
    boat.style.display = show ? "block" : "none";
    if (show) {
      boat.style.width = size + "px";
      boat.style.left = bx + "px";
      boat.style.top = by + "px";
      layout.occupied.push({ x: bx, y: by, w: size + 4, h: size + 12 });
    }
    drawLabels(ctx, layout.occupied, view);
    if (!solo && !dragging)
      renderList(numbered || state.scope ? list : visible);
  }

  function rowCard(row, index) {
    const { v, quote } = row;
    const price = quote
      ? `<strong>${fmt(quote)}</strong><small>${t(priceUnit)}</small>`
      : t("On request");
    const media =
      style() === "numbered"
        ? `<b class="map-index">${state.page * pageSize + index + 1}</b>`
        : mode === "prices"
          ? ""
          : photo(v, undefined, { small: true });
    const extra = options.metric(row.metric);
    return `<article data-row="${v.id}">
    <button type="button" class="map-open" data-preview="${v.id}">
    ${media}
    <span class="map-meta"><span class="map-area">${t(v.area)}</span><strong class="map-name">${html(name(v))}</strong>
    ${v.mtr ? `<span class="map-station">${icon("train")}${t(v.mtr)}</span>` : ""}
    <span class="map-price">${price}</span>
    ${extra ? `<small class="map-metric">${extra}</small>` : ""}</span></button>
    ${bookmark(v)}
    <button type="button" data-locate="${v.id}" title="${t("Show on map")}" aria-label="${t("Show on map")} · ${html(name(v))}">${icon("target")}</button>
   </article>`;
  }
  function renderList(list) {
    const offset = state.page * pageSize;
    const scope = !!state.scope;
    const title = scope
      ? list.length === 1
        ? "Location"
        : "Selected group"
      : numbered
        ? "Venue index"
        : mode === "prices"
          ? eventPrice
            ? "Ceremony fee"
            : "Table prices"
          : "Venues in view";
    const count =
      scope || (small() && !numbered)
        ? list.length
        : numbered
          ? (list.length ? offset + 1 : 0) +
            "–" +
            (offset + list.length) +
            " / " +
            rows.length
          : list.length + " / " + rows.length;
    const headingKey = [title, count, state.drawer, small()].join();
    if (headingKey !== lastHeading) {
      lastHeading = headingKey;
      const paging =
        listButton("prev", "back", "Previous", !state.page) +
        listButton("next", "next", "Next", state.page === limitPage);
      const photoNav =
        mode === "photos" && !scope && !numbered && !small()
          ? listButton("before", "back", "Previous") +
            listButton("after", "next", "Next")
          : "";
      const grip = find(".map-grip");
      grip.setAttribute(
        "aria-label",
        t(state.drawer === 0 ? "Show map and list" : "Show full map"),
      );
      grip.innerHTML = icon(state.drawer === 0 ? "rows" : "map");
      heading.innerHTML = `<div class="map-caption" aria-live="polite"><h2>${t(title)}</h2><small>${count} ${t(list.length === 1 && !numbered ? "venue" : "venues")}</small></div>
    ${scope ? listButton("back", "cross", "Clear selection") : numbered ? paging : sortControl + photoNav}
    ${listButton("resize", state.drawer === 2 ? "down" : "up", state.drawer === 2 ? "Show map and list" : "Show full list")}
    ${mode === "prices" ? `<small class="map-basis">${t(eventPrice ? "From HK$ per ceremony" : "From HK$ per table")} · ${t("*Service charge unknown")}</small>` : ""}`;
    }
    const key = [style(), scope, state.page, ...list.map((r) => r.id)].join();
    if (lastRows === key) return;
    lastRows = key;
    cards.classList.toggle("members", scope);
    cards.innerHTML = list.length
      ? list.map(rowCard).join("")
      : `<div class="map-empty">${t(rows.length ? "No venues in view" : "No venues match")}
  <button type="button" ${rows.length ? 'data-map="fit"' : 'data-click="reset"'}>${t(rows.length ? "Fit all" : "Reset")}</button></div>`;
    cards.scrollTop = state.scroll?.top ?? 0;
    cards.scrollLeft = state.scroll?.left ?? 0;
  }
  function drawer(value) {
    state.drawer = clamp(value, 0, 2);
    root.dataset.drawer = state.drawer;
    schedule();
  }
  function hintFor(el) {
    if (cards)
      for (const card of cards.children)
        card.classList.toggle(
          "lit",
          !!el?.dataset.ids.split(" ").includes(card.dataset.row),
        );
    if (!el || dragging || small()) {
      hint.hidden = true;
      return;
    }
    const list = sorted(members(el)),
      row = list[0];
    const title =
      list.length === 1 ? html(name(row.v)) : list.length + " " + t("venues");
    const second =
      list.length === 1
        ? t(row.v.area) + " · " + fmt(row.quote)
        : list
            .slice(0, 2)
            .map((r) => html(name(r.v)))
            .join(" · ") + (list.length > 2 ? " +" + (list.length - 2) : "");
    hint.innerHTML =
      photo(row.v, undefined, { small: true }) +
      `<div><b>${title}</b><small>${second}</small></div>`;
    hint.hidden = false;
    hint.style.left =
      clamp(
        el.offsetLeft - hint.offsetWidth / 2,
        8,
        width - hint.offsetWidth - 8,
      ) + "px";
    hint.style.top =
      (el.offsetTop > hint.offsetHeight + 48
        ? el.offsetTop - hint.offsetHeight - 41
        : el.offsetTop + 41) + "px";
  }
  function highlight(id) {
    hoverId = id;
    for (const el of pins.children)
      el.classList.toggle(
        "lit",
        !!id && el.dataset.ids.split(" ").includes(id),
      );
  }
  function turn(step) {
    clear();
    state.page = clamp(state.page + step, 0, limitPage);
    state.scroll = undefined;
    fit();
  }
  function focusVenue(id) {
    const row = indexed.get(id);
    if (row) select([row]);
  }
  const actions = {
    in: () => zoom(1.55),
    out: () => zoom(1 / 1.55),
    fit() {
      clear();
      state.fitted = true;
      fit();
    },
    rail() {
      state.rail = !state.rail;
      find('[data-map="rail"]').setAttribute("aria-pressed", state.rail);
      schedule();
    },
    back,
    places: () => showAreas(rows, select),
    next: () => turn(1),
    prev: () => turn(-1),
    resize: () => drawer(state.drawer === 2 ? 1 : 2),
    collapse: () => drawer(state.drawer === 0 ? 1 : 0),
    before: () => shift(-1),
    after: () => shift(1),
  };
  function shift(direction) {
    const amount = cards.firstElementChild?.offsetWidth ?? 0;
    cards.scrollBy({
      left: direction * (amount + 14),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  root.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const d = button.dataset;
    if (d.map) actions[d.map]();
    if (d.ids) {
      const group = members(button);
      if (group.length > 1) select(group);
      else if (solo) box.focus({ preventScroll: true });
      else preview(group[0], focusVenue);
    }
    if (d.preview) preview(indexed.get(d.preview), focusVenue);
    if (d.locate) focusVenue(d.locate);
  };
  pins.onpointerover = (e) => {
    if (e.pointerType !== "touch") hintFor(e.target.closest(".pin"));
  };
  pins.onpointerleave = () => hintFor(null);
  pins.onfocusin = (e) => hintFor(e.target.closest(".pin"));
  pins.onfocusout = () => hintFor(null);
  if (cards) {
    cards.onscroll = () => {
      state.scroll = { top: cards.scrollTop, left: cards.scrollLeft };
    };
    cards.onpointerover = (e) => {
      if (e.pointerType !== "touch")
        highlight(e.target.closest("[data-row]")?.dataset.row);
    };
    cards.onpointerleave = () => highlight(null);
    cards.onfocusin = (e) =>
      highlight(e.target.closest("[data-row]")?.dataset.row);
    cards.onfocusout = () => highlight(null);
    const grip = find(".map-grip");
    let startY,
      swiped = false;
    grip.onpointerdown = (e) => {
      startY = e.clientY;
      swiped = false;
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointerup = (e) => {
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 14) {
        swiped = true;
        drawer(state.drawer - Math.sign(dy));
      }
    };
    grip.onclick = (e) => {
      if (swiped && e.detail) e.stopPropagation();
    };
  }
  bindGestures(box, {
    zoom,
    back,
    fit: actions.fit,
    pan(dx, dy) {
      const { x, y, k } = state.cam;
      clear();
      centre(x + dx / k, y + dy / k, k);
    },
    onDrag(active) {
      dragging = active;
      schedule();
    },
  });
  terrainData().then((layers) => {
    if (!root.isConnected) return;
    geo = layers;
    find('[data-map="rail"]').hidden = !geo.rail;
    resize();
  });
  const observer = new ResizeObserver(resize);
  observer.observe(box);
  resize();
  return {
    refresh: schedule,
    canZoom,
    zoom(direction) {
      if (state.drawer === 2) drawer(1);
      if (direction === "in") actions.in();
      else actions.out();
    },
    hasRail: () => !!geo.rail,
    toggleRail() {
      if (state.drawer === 2) drawer(1);
      actions.rail();
    },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
    },
  };
}

function bindGestures(map, { zoom, pan, back, fit, onDrag }) {
  const pointers = new Map(),
    mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  let dragged = false,
    origin,
    dragTarget;
  function local(e) {
    const r = map.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  map.onpointerdown = (e) => {
    if (
      e.button !== 0 ||
      pointers.size > 1 ||
      e.target.closest("button:not(.pin)")
    )
      return;
    if (!pointers.size) {
      dragged = false;
      origin = local(e);
      dragTarget = e.target.closest("button") || map;
    }
    pointers.set(e.pointerId, local(e));
    dragTarget.setPointerCapture(e.pointerId);
  };
  map.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = local(e);
    if (!dragged && distance(p, origin) < 5 && pointers.size === 1) return;
    if (!dragged) {
      dragged = true;
      onDrag(true);
      map.classList.add("moving");
      for (const key of pointers.keys()) map.setPointerCapture(key);
    }
    const before = [...pointers.values()];
    pointers.set(e.pointerId, p);
    const after = [...pointers.values()];
    const a = before.length === 2 ? mid(...before) : before[0],
      b = after.length === 2 ? mid(...after) : after[0];
    zoom(
      before.length === 2
        ? distance(...after) / Math.max(1, distance(...before))
        : 1,
      a.x,
      a.y,
      b.x,
      b.y,
    );
  };
  function finish(e) {
    pointers.delete(e.pointerId);
    if (!pointers.size && dragged) {
      map.classList.remove("moving");
      onDrag(false);
    }
  }
  map.onpointerup = map.onpointercancel = finish;
  map.addEventListener(
    "click",
    (e) => {
      if (e.detail && dragged && !e.target.closest("button:not(.pin)")) {
        e.stopImmediatePropagation();
        e.preventDefault();
        dragged = false;
      }
    },
    true,
  );
  map.onwheel = (e) => {
    if (
      map.closest(".single-map") &&
      !e.ctrlKey &&
      document.activeElement !== map
    )
      return;
    if (!e.deltaY || e.target.closest("button:not(.pin)")) return;
    e.preventDefault();
    const p = local(e);
    zoom(
      Math.exp(
        clamp(
          -e.deltaY * (e.ctrlKey ? 0.012 : e.deltaMode === 1 ? 0.055 : 0.0024),
          -0.42,
          0.42,
        ),
      ),
      p.x,
      p.y,
    );
  };
  map.ondblclick = (e) => {
    if (!e.target.closest("button")) {
      const p = local(e);
      zoom(1.9, p.x, p.y);
    }
  };
  map.onkeydown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (e.key === "Escape") {
      back();
      return;
    }
    if (dir) {
      pan(dir[0] * 65, dir[1] * 65);
    } else if (["-", "+", "="].includes(e.key)) {
      zoom(e.key === "-" ? 1 / 1.5 : 1.5);
    } else if (e.key === "Home") {
      fit();
    } else return;
    e.preventDefault();
  };
}
