import { suggestInstall } from "../lib/install-suggestion";
import social from "./data/social.json";
import {
  colours,
  evidenceLabels,
  photoColours,
  matchesPalette,
  orderPhotos,
  publisher,
} from "./decor.js";
import { listingRates, priceMeals, sortRows, sortMetric } from "./sorting.js";
import {
  compatibleSort,
  openSort,
  sortButton,
  sortHint,
  sortLabel,
} from "./sort-controls.js";
import { mountListings } from "./listings.js";
import { photosFor, mountGallery, photoPath, previewSet } from "./gallery.js";
import catalogue from "./data/catalogue.json";
import lexicon from "./data/words.json";
import { coversYear, price, roomFit, sessionRates } from "./pricing.js";
import {
  loadSaved,
  saveVenue,
  writePreference,
  readPreference,
  eventId,
  workspace,
  memberRole,
} from "./bookmarks.js";
import {
  mapShell,
  mountMap,
  mapViews,
  mapOrder,
  mapRows,
  mapPriceKey,
  createMapState,
} from "./map.js";
import dining from "./banquet.svg";
import skyline from "./skyline.svg";

const phoneMap = matchMedia("(max-width: 820px) and (orientation: portrait)");
const $ = (selector) => document.querySelector(selector);
const root = $("#guide"),
  sheet = $("#sheet");
const html = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const tokens = {
  layers: "m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5",
  train:
    "M5 15V6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3ZM5 11h14M8 14.5h.5m7 0h.5M12 4v7M8 18l-2 3m10-3 2 3",
  tag: "M3 4h9l9 9-8 8-10-10Z M9 8a1.2 1.2 0 1 1-2.4 0A1.2 1.2 0 1 1 9 8",
  index:
    "M9 6h12M9 12h12M9 18h12M3 5l1-1v4M3 11q1.5-2 2 0l-2 2h2M3 17q3-1 1 1-1 2 2 1-1 1",
  up: "m6 15 6-6 6 6",
  sort: "M8 20V4L4 8m4-4 4 4m4-4v16l-4-4m4 4 4-4",
  asc: "M12 20V4M5 11l7-7 7 7",
  desc: "M12 4v16M5 13l7 7 7-7",
  down: "m6 9 6 6 6-6",
  photos: "M3 5h18v14H3zM3 15l5-5 5 5 3-3 5 5M15 9h1",
  heart: "M6 3h12v18l-6-4-6 4z",
  map: "M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  rows: "M4 6h16M4 12h16M4 18h16",
  compare: "M3 5h7v14H3zM14 5h7v14h-7z",
  back: "m10 5-7 7 7 7m-7-7h18",
  next: "m14 5 7 7-7 7M3 12h18",
  cross: "m6 6 12 12M18 6 6 18",
  check: "m4 12 5 5L20 6",
  search: "M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0Zm-2 5 6 6",
  filters: "M3 7h5m4 0h9M3 17h9m4 0h5M8 4v6h4V4zM12 14v6h4v-6z",
  pin: "M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  external: "M13 4h7v7M20 4 9 15M9 5H4v15h15v-5",
  plus: "M5 12h14m-7-7v14",
  minus: "M5 12h14",
  globe:
    "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2q-9 10 0 20 9-10 0-20Z",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6m0-10v.1",
  target: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 2v6m0 8v6M2 12h6m8 0h6",
  share: "M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2",
};
const icon = (id) =>
  '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  tokens[id] +
  '"/></svg>';
const cash = (amount) =>
  `HK$${Number(amount).toLocaleString("en-HK", { maximumFractionDigits: 0 })}`;
const range = (a, b) => cash(a) + (a === b ? "" : ` – ${cash(b)}`);
const normalise = (v) =>
  v
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]/gu, "");
const languageNames = {
  "en-HK": "English",
  "zh-Hant": "繁體中文",
  "zh-Hans": "简体中文",
};
let locale = readPreference("language", "en-HK");
if (!Object.hasOwn(languageNames, locale)) locale = "en-HK";
const translate = (key, lang = locale) =>
  lang === "en-HK" ? key : (lexicon[key]?.[lang === "zh-Hant" ? 0 : 1] ?? key);
const t = (key) => html(translate(key));
const name = (v) => (locale === "en-HK" ? v.en : translate(v.zh));
const names = (v) =>
  '<span class="title">' +
  html(name(v)) +
  "</span><small>" +
  html(locale === "en-HK" ? v.zh : v.en) +
  "</small>";
const types = {
  hotel: "Hotel",
  banquet: "Banquet hall",
  restaurant: "Restaurant",
  club: "Club",
  outdoor: "Garden & terrace",
};
const meals = {
  any: "Any meal",
  lunch: "Lunch",
  dinner: "Dinner",
  both: "Lunch or dinner",
  ceremony: "Ceremony",
};
const units = { person: "per guest", table: "per table", event: "per event" };
const galleryItems = new Map(catalogue.map((v) => [v.id, photosFor(v)]));
const observed = new Map(
  catalogue.map((v) => [v.id, photoColours(galleryItems.get(v.id))]),
);
let paletteOpen = false;
const places = new Map(catalogue.map((v) => [v.id, v]));
const districts = [...new Set(catalogue.map((v) => v.district))].sort();
const dataStrings = (v) =>
  [
    v.en,
    v.zh,
    v.area,
    v.mtr,
    v.district,
    ...v.rooms.map((r) => r.name),
    ...(v.rates ?? []).map((r) => r.name),
  ].filter(Boolean);
const index = new Map(
  catalogue.map((v) => [
    v.id,
    normalise(
      dataStrings(v)
        .flatMap((value) => [value, ...(lexicon[value] ?? [])])
        .join(" "),
    ),
  ]),
);
const defaults = {
  themes: [],
  listedOnly: false,
  guests: "",
  budget: "",
  tableLimit: "",
  year: "",
  meal: "any",
  type: "",
  district: "",
  sort: "fit",
  direction: "asc",
  walk: "",
  query: "",
  style: "",
  estimate: false,
  hasCost: false,
  hasYear: false,
  affordable: false,
  capacity: false,
  promotion: false,
  image: false,
};
const settings = { ...defaults };
// Planning inputs belong to this visit. Only explicit selections are shared.
function criteria() {
  const field = (key, label, min, max) =>
    `<label class="field"><span>${t(label)}${key === "budget" ? " · HK$" : ""}</span><input data-field="${key}" placeholder="${t("Any")}" type="number" min="${min}" max="${max}" inputmode="numeric" autocomplete="off" value="${settings[key]}"></label>`;
  return (
    field("guests", "Guests", 1, 99999) +
    field("budget", "Budget", 1, 999999999) +
    field("year", "Year", 1000, 9999)
  );
}
function applies(key, values = settings) {
  if (key === "hasYear") return !!values.year;
  if (key === "estimate") return !!values.guests && !!values.budget;
  if (key === "affordable")
    return !!values.guests && !!values.budget && !!values.year;
  return true;
}
let saved = new Set(),
  saving = false,
  bookmarkError = false,
  compared = [],
  activeMap,
  mapState = createMapState();
let visibleCards = 0,
  disposeListings,
  scrolled = 0,
  lastList = "browse",
  roomIndex = -1,
  lastVenue = "",
  difference = false,
  openTimer;
const route = () => location.hash.slice(1).split("/");
const link = (url, label) =>
  '<a class="textlink" href="' +
  html(url) +
  '" rel="noopener noreferrer" target="_blank">' +
  label +
  icon("external") +
  "</a>";
const action = (command, label, symbol, cls = "", attrs = "") =>
  '<button type="button" class="' +
  cls +
  '" data-click="' +
  command +
  '" ' +
  attrs +
  ">" +
  (symbol ? icon(symbol) : "") +
  t(label) +
  "</button>";
const options = (values, current) =>
  Object.entries(values)
    .map(
      ([k, label]) =>
        '<option value="' +
        html(k) +
        '" ' +
        (String(current) === k ? "selected" : "") +
        ">" +
        t(label) +
        "</option>",
    )
    .join("");
const selector = (field, label, values) =>
  '<label class="field"><span>' +
  t(label) +
  '</span><select data-field="' +
  field +
  '">' +
  options(values, settings[field]) +
  "</select></label>";
const empty = (title, message) =>
  '<div class="empty">' +
  icon("heart") +
  "<h2>" +
  t(title) +
  "</h2><p>" +
  t(message) +
  "</p>" +
  action("reset", "Browse venues", "back", "primary") +
  "</div>";
const shared = workspace || eventId;
const readOnly = memberRole === "viewer" || memberRole === "guest";
const savedLabel = workspace
  ? "Shared with this space"
  : eventId
    ? "Shared with this event"
    : "Saved on this device";
const savedHint = workspace
  ? memberRole === "guest"
    ? "Only space members can access shared bookmarks."
    : memberRole === "viewer"
      ? "You can view this space’s bookmarks. Owners and editors can change them."
      : "Bookmarks are shared with members of this space."
  : eventId
    ? "Bookmark changes are shared with this event."
    : "Saved on this device";
const bookmark = (v) =>
  action(
    `save:${v.id}`,
    "",
    "heart",
    `bookmark${saved.has(v.id) ? " on" : ""}`,
    'aria-label="' +
      t(saved.has(v.id) ? "Remove bookmark" : "Save") +
      (shared ? " · " + t(savedLabel) : "") +
      " · " +
      html(name(v)) +
      '" aria-pressed="' +
      saved.has(v.id) +
      '" ' +
      (saving || readOnly ? "disabled" : ""),
  );
const sameOption = (a, b) =>
  ["id", "room", "rate", "tier", "drink"].every((k) => a[k] === b[k]);
function compareButton(option) {
  const inTray = compared.some((item) => sameOption(item, option));
  return action(
    "compare",
    inTray ? "In comparison" : "Compare",
    inTray ? "check" : "plus",
    inTray ? "compare on" : "compare",
    'data-pick="' +
      html(JSON.stringify(option)) +
      '" aria-pressed="' +
      inTray +
      '"',
  );
}
function toast(text) {
  clearTimeout(openTimer);
  const el = $("#notice");
  el.textContent = translate(text);
  el.classList.add("active");
  openTimer = setTimeout(() => el.classList.remove("active"), 3600);
}
function guideLogo() {
  return `<a href="#browse" class="brand" aria-label="${t("Hong Kong wedding venues")}">${skyline}<span>Hong Kong<small>Wedding Guide</small></span></a>`;
}
function utilities() {
  const back = shared
    ? `<a class="return" href="${eventId ? "/events/" + eventId : "/"}">${icon("back")}LivTales</a>`
    : "";
  return `<div class="utilities">${back}
    ${action("about", "", "info", "icon-btn", `aria-label="${t("About this guide")}"`)}
    <label class="language">${icon("globe")}<select aria-label="${t("Language")}">${options(languageNames, locale)}</select></label></div>`;
}
function header() {
  const current = route()[0];
  document.body.classList.toggle("map-page", current === "map");
  const tab = (view, label, symbol, count) =>
    '<a href="#' +
    view +
    '" ' +
    (view === current ||
    (view === "browse" && ["", "venue", "list"].includes(current))
      ? 'aria-current="page"'
      : "") +
    ">" +
    icon(symbol) +
    "<span>" +
    t(label) +
    "</span>" +
    (count ? `<b>${count}</b>` : "") +
    "</a>";
  const nav =
    "<nav>" +
    tab("browse", "Venues", "grid") +
    tab("map", "Map", "map") +
    tab("saved", "Saved", "heart", saved.size) +
    tab("compare", "Compare", "compare", compared.length) +
    "</nav>";
  $("#head").innerHTML =
    current === "map" && phoneMap.matches
      ? nav
      : `<div class="shell">${guideLogo()}${current === "map" ? mapModes() : ""}${nav}${utilities()}</div>`;
}
function getMatches(bookmarks = false, s = settings) {
  const q = normalise(s.query);
  const rows = [];
  for (const v of catalogue) {
    if (bookmarks && !saved.has(v.id)) continue;
    if (!matchesPalette(v, observed.get(v.id), s.themes, s.listedOnly))
      continue;
    if (
      (q && !index.get(v.id).includes(q)) ||
      (s.type && s.type !== v.type) ||
      (s.district && s.district !== v.district) ||
      (s.walk && (v.walk == null || v.walk > Number(s.walk))) ||
      (s.image && !galleryItems.get(v.id).length) ||
      (s.promotion && !v.offers?.length)
    )
      continue;
    const rooms = v.rooms.filter(
      (r) => r.max && (!s.guests || r.max >= s.guests),
    );
    if (
      s.capacity &&
      !rooms.length &&
      !(v.rates ?? []).some(
        (r) =>
          !r.referenceOnly &&
          r.seats &&
          v.rooms.some(
            (h) =>
              (!r.room || r.room === h.name) &&
              h.tables &&
              (!s.guests || h.tables * r.seats >= s.guests),
          ),
      )
    )
      continue;
    const { rates, first } = listingRates(v, s);
    if (
      s.tableLimit &&
      !(sortMetric({ v, rates }, "anyTable")?.value <= Number(s.tableLimit))
    )
      continue;
    if (!rates.length && (s.style || s.hasCost || s.meal !== "any")) continue;
    if (s.hasYear && !rates.length) continue;
    if (s.estimate && !(first?.cost?.low <= s.budget)) continue;
    if (s.affordable && !first) continue;
    const size = rooms.length
      ? Math.min(...rooms.map((room) => room.max))
      : Infinity;
    const rank =
      (first?.current ? 6 : 0) +
      (!s.year && first?.rate.until ? 2 : 0) +
      (rooms.length || (!s.guests && v.rooms.some((room) => room.tables))
        ? 3
        : 0) +
      (first?.cost ? 2 : first ? 1 : 0) +
      Math.min(2, galleryItems.get(v.id).length) +
      (v.walk != null && v.walk <= 10 ? 1 : 0) -
      (first?.fit === false ? 6 : 0) -
      (s.budget && first?.cost?.low > s.budget ? 4 : 0);
    rows.push({
      v,
      first,
      rank,
      size,
      photos: galleryItems.get(v.id).length,
      rates,
    });
  }
  return sortRows(rows, s, name, locale);
}
const extraFilters = {
  estimate: "Estimates starting within budget",
  hasCost: "Has a published rate",
  hasYear: "Rates reaching chosen year",
  affordable: "Confirmed year and capacity within budget",
  capacity: "Room with confirmed seated capacity",
  promotion: "Has published offers",
  image: "Has a photo",
};
function dot(key) {
  return `<i class="swatch swatch-${key}" aria-hidden="true"></i>`;
}
function colourLabel(key) {
  return dot(key) + t(colours[key]);
}
function coverSet(v, room) {
  const photos = galleryItems.get(v.id);
  return !room && !settings.themes.length
    ? photos
    : orderPhotos(photos, room, settings.themes);
}
function paletteControl() {
  const selected = settings.themes;
  const summary = selected.length
    ? selected.map((key) => t(colours[key])).join(" · ")
    : t("All colours");
  const swatches = (selected.length ? selected : Object.keys(colours))
    .map(dot)
    .join("");
  return (
    '<details class="palette"' +
    (paletteOpen ? " open" : "") +
    "><summary><strong>" +
    t("Colour themes") +
    '</strong><span class="samples">' +
    swatches +
    '</span><span class="selection">' +
    (settings.listedOnly ? `${t("Venue-listed")} · ` : "") +
    summary +
    "</span></summary>" +
    '<div class="colour-options" role="group" aria-label="' +
    t("Colour themes") +
    '">' +
    action(
      "tone",
      "All colours",
      null,
      "colour-option",
      `aria-pressed="${!selected.length}"`,
    ) +
    Object.keys(colours)
      .map(
        (key) =>
          '<button type="button" class="colour-option" data-click="tone:' +
          key +
          '" aria-pressed="' +
          selected.includes(key) +
          '">' +
          colourLabel(key) +
          "</button>",
      )
      .join("") +
    '</div><div class="palette-note"><small>' +
    t("Showing any selected colour") +
    " · " +
    t(
      "Colours can reflect lighting, furnishings or past setups. Confirm choices and fees with the venue.",
    ) +
    '</small><label class="check"><input type="checkbox" id="listed" ' +
    (settings.listedOnly ? "checked" : "") +
    ">" +
    t("Venue sources only") +
    "</label></div></details>"
  );
}
function refreshColours(focus) {
  const control = $(".palette");
  paletteOpen = control.open;
  control.outerHTML = paletteControl();
  $(focus)?.focus({ preventScroll: true });
  visibleCards = 0;
  mapState = createMapState(mapState);
  results();
}
function colourRow(v) {
  const published = v.decor?.colors ?? [];
  const seen = observed.get(v.id);
  const all = settings.listedOnly
    ? published
    : [...new Set([...published, ...seen])];
  if (!all.length) return "";
  const shown = all.filter((c) => settings.themes.includes(c));
  const samples = shown.length ? shown : all;
  const label = samples.map((c) => translate(colours[c])).join(" · ");
  const listed = samples.filter((c) => published.includes(c));
  const evidence = !listed.length
    ? "Seen in photos"
    : listed.length === samples.length
      ? evidenceLabels[v.decor.kind]
      : "Colour themes";
  return (
    '<div class="card-palette" title="' +
    html(label) +
    '"><span class="samples" role="img" aria-label="' +
    html(label) +
    '">' +
    samples.map(dot).join("") +
    "</span><small>" +
    t(evidence) +
    "</small></div>"
  );
}
// Static symbols keep profile links usable without a social script or a font download.
function profileIcon(platform) {
  if (platform === "REDnote")
    return '<span class="rednote" aria-hidden="true">小红书</span>';
  const mark =
    platform === "Instagram"
      ? '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.4" cy="6.8" r="1.2" fill="currentColor" stroke="none"/>'
      : '<path fill="currentColor" stroke="none" d="M21.9 12a9.9 9.9 0 1 0-11.5 9.77v-6.92H8V12h2.4V9.82c0-2.78 1.63-4.3 4.16-4.3 1.2 0 2.45.21 2.45.21v2.73h-1.38c-1.37 0-1.8.85-1.8 1.72V12h3.06l-.49 2.85h-2.57v6.88A9.9 9.9 0 0 0 21.9 12Z"/>';
  return (
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
    mark +
    "</svg>"
  );
}
function profileLinks(v) {
  const accounts = (social[v.id] ?? []).filter((item) => !item.post);
  if (!accounts.length) return "";
  const context = t(
    accounts.every((item) => item.brand) ? "Brand account" : "Official pages",
  );
  const links = accounts.map((item) => {
    const label = [
      t(item.platform),
      t(item.label || (item.brand ? "Brand account" : "Official pages")),
      html(name(v)),
    ].join(" · ");
    return (
      '<a class="profile" href="' +
      html(item.source) +
      '" aria-label="' +
      label +
      '" title="' +
      label +
      '" target="_blank" rel="noopener noreferrer">' +
      profileIcon(item.platform) +
      "</a>"
    );
  });
  return (
    '<div class="profiles" role="group" aria-label="' +
    context +
    '"><small>' +
    context +
    "</small>" +
    links.join("") +
    "</div>"
  );
}
function decorSource(url, label) {
  const page = new URL(url).hash.match(/^#page=(\d+)$/u)?.[1];
  return link(url, t(label) + (page ? ` · ${t("Page")} ${page}` : ""));
}
function inspiration(v) {
  const listed = v.decor;
  const seen = observed.get(v.id);
  const chips = seen
    .map(
      (c) =>
        '<button type="button" class="colour-option" data-click="example:' +
        c +
        '">' +
        colourLabel(c) +
        "</button>",
    )
    .join("");
  const posts = (social[v.id] ?? []).filter((item) => item.post);
  const documented = listed
    ? '<div class="documented"><h3>' +
      t(evidenceLabels[listed.kind]) +
      '</h3><div class="colour-options">' +
      listed.colors
        .map((c) => `<span class="colour-option">${colourLabel(c)}</span>`)
        .join("") +
      "</div><p>" +
      t(listed.text) +
      "</p>" +
      '<div class="decor-sources">' +
      decorSource(listed.source, "Theme details") +
      (listed.related ? decorSource(listed.related, "Related source") : "") +
      "</div></div>"
    : "";
  const socialLinks = posts
    .map(
      (item) =>
        '<div class="wedding-post">' +
        link(item.source, `${t(item.platform)} · ${t(item.post)}`) +
        link(item.via, t("Source article")) +
        "</div>",
    )
    .join("");
  const redSearch =
    "https://www.xiaohongshu.com/search_result?keyword=" +
    encodeURIComponent(translate(v.zh, "zh-Hans") + " 婚宴布置");
  return (
    '<section class="block inspiration">' +
    (documented || chips
      ? '<div class="hues">' +
        documented +
        (chips
          ? "<h3>" +
            t("Seen in photos") +
            '</h3><div class="colour-options">' +
            chips +
            "</div><small>" +
            t(
              "Choose any colour to see a matching setup. Past decorations may cost extra.",
            ) +
            "</small>"
          : "") +
        "</div>"
      : '<div class="hues"><h3>' +
        t("Colour themes") +
        "</h3><p>" +
        t("No wedding colours verified for this space.") +
        "</p></div>") +
    '<div class="social"><h3>' +
    t("More photos") +
    "</h3>" +
    socialLinks +
    "<div>" +
    (v.morePhotos
      ? link(
          v.morePhotos,
          t(publisher(v.morePhotos)) +
            (v.morePhotos.includes("/posts/")
              ? " · " + t("Additional post")
              : ""),
        )
      : "") +
    link(redSearch, t("Search REDnote")) +
    "</div><small>" +
    t("Social platforms may require sign-in.") +
    "</small></div></section>"
  );
}
function creditText(item) {
  return [item.room || item.caption, publisher(item.source)]
    .filter(Boolean)
    .map((translateKey) => translate(translateKey))
    .join(" · ");
}

function searchBox(placeholder = "Search venues, areas or MTR") {
  return (
    '<label class="search">' +
    icon("search") +
    '<input id="search" type="search" autocomplete="off" value="' +
    html(settings.query) +
    '" placeholder="' +
    t(placeholder) +
    '" aria-label="' +
    t("Search") +
    '"></label>'
  );
}
function primaryFields() {
  const districtOpts = Object.fromEntries(districts.map((d) => [d, d]));
  return (
    criteria() +
    selector("meal", "Meal", {
      any: "Any meal",
      lunch: "Lunch",
      dinner: "Dinner",
      ceremony: "Ceremony",
    }) +
    selector("district", "District", { "": "All districts", ...districtOpts }) +
    selector("type", "Type", { "": "All venues", ...types })
  );
}
function controls() {
  const count = [
    ...Object.keys(extraFilters),
    "walk",
    "style",
    "tableLimit",
  ].filter((k) => settings[k]).length;
  return (
    '<div class="filters">' +
    searchBox() +
    primaryFields() +
    '<div class="control-end">' +
    action("filters", "Filters", "filters", "outline") +
    (count ? `<i>${count}</i>` : "") +
    action("reset", "Reset", null, "reset") +
    "</div></div>"
  );
}
function presentRate(rate, cost, selection = {}) {
  if (!rate) return t("Quote needed");
  const amounts =
    selection.tier === undefined ? rate.prices : [rate.prices[selection.tier]];
  const basis = cost
    ? range(cost.low, cost.high)
    : range(Math.min(...amounts), Math.max(...amounts)) +
      " " +
      t(units[rate.unit]);
  return (rate.from ? `${t("From")} ` : "") + basis;
}
function ratePeriod(rate) {
  if (!rate) return t("Quote needed");
  if (rate.referenceOnly) return t("Expired · reference only");
  return rate.until
    ? !settings.year || coversYear(rate, settings.year)
      ? `${t("Rates through")} ${html(rate.until)}`
      : `${html(rate.until.slice(0, 4))} · ${t("Reference")}`
    : t("Check dates");
}
function capacity(room) {
  if (!room) return t("Check seating plan");
  return (
    [
      room.max ? `${room.max} ${t("seats")}` : "",
      room.tables ? `${room.tables} ${t("tables")}` : "",
    ]
      .filter(Boolean)
      .join(" · ") || t("Check seating plan")
  );
}
function locationLine(v) {
  return (
    t(v.area) +
    (v.mtr && v.mtr !== v.area ? ` · ${t(v.mtr)}` : "") +
    (v.walk != null ? ` · ${v.walk} ${t("min walk")}` : "")
  );
}
function pickRoom(v, first) {
  if (first?.rate.room) return v.rooms.find((r) => r.name === first.rate.room);
  if (!settings.guests)
    return v.rooms
      .slice()
      .sort((a, b) => (b.max ?? b.tables ?? 0) - (a.max ?? a.tables ?? 0))[0];
  return (
    v.rooms
      .filter((r) => r.max >= settings.guests)
      .sort((a, b) => a.max - b.max)[0] ?? v.rooms[0]
  );
}
function photo(v, room, { illustrated = false, small = false } = {}) {
  const item = illustrated ? null : coverSet(v, room)[0];
  const url = item?.url;
  const previews = url && previewSet(url, small ? "small" : "card");
  return (
    '<div class="picture art-' +
    (v.id.length % 3) +
    '">' +
    dining +
    '<span class="illustrated">' +
    t("Illustration") +
    "</span>" +
    (url
      ? '<img data-venue="' +
        v.id +
        '" alt="' +
        t("Venue photo") +
        " · " +
        html(name(v)) +
        '" loading="lazy" decoding="async" referrerpolicy="no-referrer" ' +
        (previews ? `srcset="${html(previews)}" ` : "") +
        'src="' +
        html(photoPath(url)) +
        '"><span class="image-label">' +
        html(creditText(item)) +
        "</span>"
      : "") +
    "</div>"
  );
}
function renderGallery(host, v, room, at) {
  const items = coverSet(v, room);
  const full = host === sheet;
  const gallery = mountGallery(host, items, {
    full,
    t: translate,
    title: name(v),
    icon,
    start: Math.max(
      0,
      items.findIndex((item) => item.url === at),
    ),
    source: v.photoSource ?? v.sources[0],
    fallback: photo(v, undefined, { illustrated: true }),
    open: (url) => openPhotos(v, room, url),
  });
  if (full) {
    gallery.tabIndex = -1;
    gallery.focus({ preventScroll: true });
  }
}
function openPhotos(v, room, url) {
  modal("Gallery", "");
  renderGallery(sheet, v, room, url);
}
function galleryBadge(v) {
  const count = galleryItems.get(v.id).length;
  if (count < 2) return "";
  return action(
    "photo:" + v.id,
    String(count),
    "photos",
    "gallery-badge",
    'aria-label="' + t("Gallery") + " · " + count + " · " + html(name(v)) + '"',
  );
}
function costBlock(first, metric) {
  if (!first)
    return (
      '<div class="amount"><b>' +
      t("Quote needed") +
      "</b><small>" +
      t("Check dates") +
      "</small></div>"
    );
  const { rate, cost, fit } = first;
  if (metric && priceMeals[settings.sort] && !settings.guests) {
    const notes = [
      rate.service == null
        ? t("Service unknown")
        : (rate.service ? rate.service + "% " : "") + t("Service included"),
    ];
    if (rate.unit === "table")
      notes.push(
        rate.seats
          ? t("per table of") + " " + rate.seats
          : t("Seats not stated"),
      );
    if (metric.minimum) notes.push(t("Minimum applies"));
    return `<div class="amount ranked"><small>${t(meals[rate.meal])} · ${ratePeriod(rate)}</small><b>${metricText(metric)}</b><small>${notes.join(" · ")}</small></div>`;
  }
  return (
    '<div class="amount"><small>' +
    t(meals[rate.meal]) +
    " · " +
    ratePeriod(rate) +
    "</small><b>" +
    presentRate(rate, cost) +
    '</b><small class="' +
    (fit === false || (settings.budget && cost?.low > settings.budget)
      ? "warning"
      : "") +
    '">' +
    (!settings.guests
      ? service(rate)
      : fit === false
        ? t(cost?.minimum ? "Check minimum" : "Check capacity")
        : settings.budget && cost?.low > settings.budget
          ? t("Over budget")
          : rate.service == null
            ? t("Service unknown")
            : cost
              ? t("Before extras")
              : t("Table size unknown")) +
    "</small></div>"
  );
}
function roomSummary(v) {
  const seats = v.rooms.map((r) => r.max).filter(Boolean);
  const tables = v.rooms.map((r) => r.tables).filter(Boolean);
  const values = seats.length ? seats : tables;
  const lo = Math.min(...values),
    hi = Math.max(...values);
  return (
    v.rooms.length +
    " " +
    t("rooms") +
    (values.length
      ? " · " +
        (lo === hi ? hi : lo + "–" + hi) +
        " " +
        t(seats.length ? "seats" : "tables")
      : "")
  );
}
function metricText(metric) {
  const key = settings.sort;
  if (key === "fit" || key === "name") return "";
  if (!metric)
    return t(
      priceMeals[key] || key === "estimate"
        ? "No comparable rate"
        : "Not listed",
    );
  const { value } = metric;
  if (priceMeals[key]) {
    const amount =
      "HK$" + value.toLocaleString("en-HK", { maximumFractionDigits: 2 });
    const unit =
      key === "ceremony"
        ? "per event"
        : key.endsWith("Table")
          ? "per table"
          : "per guest";
    return `${t("From")} ${amount} ${t(unit)}`;
  }
  if (key === "estimate") return cash(value);
  if (key === "expiry") return t("Rates through") + " " + html(value);
  if (key === "walk") return value + " " + t("min walk");
  if (key === "offers" || key === "photos")
    return t(sortLabel(key)) + " · " + value;
  return t(sortLabel(key, settings.guests)) + " · " + value + " " + t("seats");
}

function metricLine(metric) {
  const key = settings.sort;
  if (metric && (key === "estimate" || (priceMeals[key] && !settings.guests)))
    return "";
  const text = metricText(metric);
  if (!text) return "";
  return `<div class="sort-value${metric ? "" : " missing"}">${text}</div>`;
}

function card({ v, first, metric }, compact) {
  const room = pickRoom(v, first);
  const href = `#venue/${v.id}`;
  const venueOption = { id: v.id };
  if (first) venueOption.rate = v.rates.indexOf(first.rate);
  if (room && (first?.rate.room || v.rooms.length === 1))
    venueOption.room = v.rooms.indexOf(room);
  return (
    '<article class="venue-card ' +
    (compact ? "compact" : "") +
    '"><div class="media"><a href="' +
    href +
    '" aria-label="' +
    t("View details") +
    " · " +
    html(name(v)) +
    '">' +
    photo(v, undefined, { small: compact }) +
    '</a><span class="chip">' +
    t(types[v.type]) +
    "</span>" +
    bookmark(v) +
    galleryBadge(v) +
    "</div>" +
    '<div class="identity"><div class="eyeline">' +
    icon("pin") +
    locationLine(v) +
    '</div><h3><a href="' +
    href +
    '">' +
    names(v) +
    '</a></h3><div class="room-line">' +
    (!settings.guests && !first?.rate.room && v.rooms.length > 1
      ? roomSummary(v)
      : room
        ? `${t(room.name)} · ${capacity(room)}`
        : t("Check seating plan")) +
    "</div>" +
    colourRow(v) +
    metricLine(metric) +
    "</div>" +
    costBlock(first, metric) +
    '<div class="actions">' +
    compareButton(venueOption) +
    '<a class="round" href="' +
    href +
    '" aria-label="' +
    t("View details") +
    '">' +
    icon("next") +
    "</a></div></article>"
  );
}
function sortCoverage(matches) {
  const known = matches.filter((row) => row.metric).length;
  return known < matches.length
    ? `<strong>${t("Comparable venues")} · ${known} / ${matches.length}</strong> `
    : "";
}

function results() {
  disposeListings?.();
  disposeListings = undefined;
  const page = route()[0] || "browse",
    list = page === "list";
  activeMap?.destroy();
  activeMap = undefined;
  const target = $("#results");
  if (page === "saved" && bookmarkError) {
    target.innerHTML =
      '<p class="warning">' +
      t("Bookmarks unavailable. Check access or try again.") +
      "</p>";
    return;
  }
  const matches = getMatches(page === "saved", mapSort());
  if (page === "map") {
    target.innerHTML = mapShell(t, icon, catalogue.length);
    startMap(matches);
    return;
  }
  const total = matches.length;
  const toggle = (view, label, symbol) =>
    '<a href="#' +
    view +
    '" aria-label="' +
    t(label) +
    '" title="' +
    t(label) +
    '" class="icon-btn ' +
    (view === page ? "current" : "") +
    '">' +
    icon(symbol) +
    "</a>";
  target.innerHTML =
    '<div class="summary"><h2>' +
    total +
    " " +
    t("venues") +
    '</h2><div class="arrange">' +
    sortButton(settings, t, icon) +
    (page === "saved"
      ? action("compare-saved", "Compare saved", "compare", "outline")
      : '<div class="modes">' +
        toggle("browse", "Gallery", "grid") +
        toggle("list", "Table", "rows") +
        toggle("map", "Map", "map") +
        "</div>") +
    "</div></div>";
  if (!total) {
    target.insertAdjacentHTML(
      "beforeend",
      page === "saved" && !saved.size
        ? empty(
            "No saved venues yet",
            readOnly
              ? savedHint
              : "Tap the bookmark on a venue to keep it here.",
          )
        : empty(
            "No venues match",
            settings.hasYear || settings.affordable
              ? "No rates found for this year. Remove the year filter to see reference menus."
              : "Try a wider area or remove a filter.",
          ),
    );
    return;
  }
  const ordered = !["fit", "name"].includes(settings.sort);
  const coverage = ordered ? sortCoverage(matches) : "";
  const hint = ordered
    ? sortHint(settings.sort, settings.guests)
    : settings.guests
      ? "Rates may come from earlier years. Check each menu’s dates."
      : "Enter a guest count to estimate the total.";
  target.insertAdjacentHTML(
    "beforeend",
    `<small class="rate-notice" role="status">${coverage}${t(hint)}</small>`,
  );
  target.insertAdjacentHTML(
    "beforeend",
    '<div class="' +
      (list ? "compact-list" : "card-grid") +
      '"></div><small class="list-count" role="status"></small>',
  );
  const status = target.querySelector(".list-count");
  disposeListings = mountListings(status.previousElementSibling, matches, {
    restored: visibleCards,
    onCoverError: retryCover,
    render: (row) => card(row, list),
    cover: ({ v }) => {
      const photo = coverSet(v)[0];
      return (
        photo && {
          src: photoPath(photo.url),
          srcset: previewSet(photo.url, list ? "small" : "card"),
        }
      );
    },
    onCount: (count) => {
      visibleCards = count;
      status.textContent = count + " / " + total + " " + translate("venues");
    },
  });
}
function listings(page) {
  if (page === "map") {
    root.innerHTML =
      '<h1 class="map-title">' +
      t("Map") +
      "</h1>" +
      mapBar() +
      '<section id="results"></section>';
    results();
    return;
  }
  const first = page === "browse" || page === "list";
  root.innerHTML =
    (first
      ? '<div class="banner"><div><p>HONG KONG &nbsp; / &nbsp; 香港</p><h1>' +
        t("Wedding venues") +
        "</h1><span>" +
        catalogue.length +
        " " +
        t("venues") +
        " · " +
        districts.length +
        " " +
        t("Districts") +
        '</span></div><div class="scene"></div></div>'
      : '<div class="subhead"><h1>' +
        t("Saved") +
        "</h1><span>" +
        t(savedLabel) +
        "</span></div>") +
    controls() +
    paletteControl() +
    (shared
      ? '<small class="share-notice">' +
        icon("heart") +
        t(savedHint) +
        "</small>"
      : "") +
    '<section id="results"></section>' +
    foot();
  if (first) $(".scene").append($("#drawing").content.cloneNode(true));
  results();
}
function foot() {
  return (
    "<footer>" +
    action("about", "About the prices", "info", "plain") +
    "<span>" +
    t("Last reviewed") +
    " · 2026-12-12</span></footer>"
  );
}

function mapModes() {
  return (
    '<div class="map-views" role="group" aria-label="' +
    t("Map view") +
    '">' +
    Object.entries(mapViews)
      .map(([id, label]) =>
        action(
          "view:" + id,
          label,
          id === "explore" ? "map" : id === "photos" ? "photos" : "tag",
          "",
          `aria-pressed="${mapState.mode === id}"`,
        ),
      )
      .join("") +
    "</div>"
  );
}
function numberedButton() {
  return `<button type="button" data-click="number" class="outline" aria-pressed="${mapState.numbered}" aria-label="${t("Numbered")}" title="${t("Numbered")}">${icon("index")}<span>${t("Numbered")}</span></button>`;
}
function mapOptions() {
  const zoomButton = (direction, symbol, label) =>
    action(
      "zoom:" + direction,
      "",
      symbol,
      "outline",
      `aria-label="${t(label)}" ${activeMap.canZoom(direction) ? "" : "disabled"}`,
    );
  modal(
    "Map options",
    `<div class="map-options">
    ${mapModes()}
    ${numberedButton()}
    ${activeMap.hasRail() ? action("rail", "Show MTR lines", "train", "outline", `aria-label="${t("Show MTR lines")}" aria-pressed="${mapState.rail}"`) : ""}
    <div class="map-zoom"><span>${t("Zoom")}</span>
      ${zoomButton("out", "minus", "Zoom out")}${zoomButton("in", "plus", "Zoom in")}
    </div>
    ${utilities()}
  </div>`,
  );
}
function mapBar() {
  const prices = mapState.mode === "prices";
  const active = prices
    ? (priceMeals[settings.sort] ?? settings.meal)
    : settings.type;
  const quick = prices
    ? { any: "Any meal", lunch: "Lunch", dinner: "Dinner" }
    : {
        "": "All venues",
        hotel: "Hotel",
        restaurant: "Restaurant",
        outdoor: "Garden & terrace",
      };
  const count =
    Object.keys(defaults).filter(
      (k) =>
        !["sort", "direction", "query", "themes"].includes(k) &&
        settings[k] !== defaults[k],
    ).length + settings.themes.length;
  return `<div class="map-bar">
  ${phoneMap.matches ? guideLogo() : ""}
  ${searchBox(phoneMap.matches ? "Venue, area, MTR" : undefined)}
  <div class="map-quick">${Object.entries(quick)
    .map(([key, label]) =>
      action(
        "quick:" + key,
        label,
        null,
        "",
        `aria-pressed="${active === key}"`,
      ),
    )
    .join("")}</div>
  <button type="button" data-click="filters" class="outline" aria-label="${t("Filters")}">${icon("filters")}<span>${t("Filters")}</span>${count ? "<b>" + count + "</b>" : ""}</button>
  ${
    phoneMap.matches
      ? action(
          "map-options",
          "",
          "layers",
          "icon-btn",
          `aria-label="${t("Map options")}" aria-haspopup="dialog"`,
        )
      : numberedButton()
  }
 </div>`;
}
function showAreas(rows, select) {
  const groups = new Map();
  for (const row of rows) {
    const area = row.v.area;
    if (!groups.has(area)) groups.set(area, []);
    groups.get(area).push(row);
  }
  const areas = [...groups].sort((a, b) => b[1].length - a[1].length);
  modal(
    "Jump to area",
    `<div class="map-areas">${areas.map(([key, items], i) => `<button type="button" data-area="${i}">${t(key)} <b>${items.length}</b></button>`).join("")}</div>` +
      (!rows.length ? t("No venues match") : "") +
      `<div class="dialog-end">${action("map-all", "All venues", "map", "outline")}</div>`,
  );
  sheet.querySelector(".map-areas").onclick = (e) => {
    const el = e.target.closest("[data-area]");
    if (el) {
      sheet.close();
      select(areas[Number(el.dataset.area)][1]);
    }
  };
}
function preview({ v, quote, first }, locate) {
  const rate = quote?.rate ?? first?.rate;
  const option = rate
    ? { id: v.id, rate: v.rates.indexOf(rate) }
    : { id: v.id };
  const room = rate?.room && v.rooms.find((r) => r.name === rate.room);
  modal(
    name(v),
    `<div class="map-preview">
  <div class="map-address">${icon("pin")}${locationLine(v)}</div>
  <div class="map-album"></div>
  <div class="map-offer">
   <h3>${rate ? presentRate(rate) : t("Quote needed")}</h3>
   ${bookmark(v)}
   ${rate ? `<p>${room ? t(room.name) + " · " : ""}${t(meals[rate.meal])}<span>${service(rate)} · ${ratePeriod(rate)}</span></p>` : ""}
  </div>
  <div class="map-actions">
   <button type="button" class="outline" data-locate>${icon("map")}${t("Show on map")}</button>
   ${compareButton(option)}
   <a class="primary" href="#venue/${v.id}">${t("View details")}${icon("next")}</a>
  </div>
 </div>`,
  );
  sheet.querySelector("[data-locate]").onclick = () => {
    sheet.close();
    locate(v.id);
  };
  renderGallery(sheet.querySelector(".map-album"), v, room);
}
function startMap(rows, solo = false) {
  const state = solo ? createMapState() : mapState;
  const filtered = Object.keys(defaults).some((key) =>
    key === "themes"
      ? settings.themes.length
      : !["sort", "direction"].includes(key) && settings[key] !== defaults[key],
  );
  const order = mapSort();
  const key = mapPriceKey(order);
  activeMap = mountMap($(".atlas"), mapRows(rows, order), state, {
    t,
    translate,
    name,
    html,
    icon,
    photo,
    bookmark,
    isSaved: (id) => saved.has(id),
    preview,
    showAreas,
    settings: order,
    filtered,
    sortControl: sortButton(order, t, icon),
    metric: (metric) => (order.sort === key ? "" : metricText(metric)),
  });
}
function mapSort() {
  return route()[0] === "map" ? mapOrder(settings, mapState) : settings;
}
function mapInfo() {
  modal(
    "Map",
    `<p>${t("Locations are approximate. Check the venue address before travelling.")}</p><p>${t("Drag to pan. Pinch or scroll to zoom. Choose a count to see the venues.")}</p>
 <p>${t("Use the arrows to pan, + or − to zoom and Home to fit. Select Numbered to match eight pins to the list.")}</p>
 <p>${t("Group prices show the lowest matching rate including known service charges. Check table sizes and minimums.")} ${t("*Service charge unknown")}</p>
 <p>${t("Rail lines are schematic.")}</p>
 <small>${link("https://data.gov.hk/en-data/dataset/hk-landsd-openmap-b50k-topographic-map-of-hong-kong", t("Map source"))}
 © Government of the Hong Kong SAR, Lands Department, DATA.GOV.HK. Adapted from the 1:50 000 topographic map.</small>`,
  );
}
function modal(title, body) {
  sheet.innerHTML =
    '<div class="dialog-head"><h2 id="sheet-title">' +
    t(title) +
    "</h2>" +
    action("close", "", "cross", "icon-btn", `aria-label="${t("Close")}"`) +
    "</div>" +
    body;
  sheet.setAttribute("aria-labelledby", "sheet-title");
  sheet.scrollTop = 0;
  sheet.showModal();
}
function filterPanel() {
  const map = route()[0] === "map";
  const checks = Object.entries(extraFilters)
    .map(
      ([key, label]) =>
        '<label class="check"><input type="checkbox" name="' +
        key +
        '" ' +
        (settings[key] ? "checked" : "") +
        (applies(key) ? "" : " disabled") +
        ">" +
        t(label) +
        "</label>",
    )
    .join("");
  modal(
    "More filters",
    '<form id="filter-form">' +
      (map
        ? '<div class="map-fields">' +
          primaryFields() +
          "</div>" +
          paletteControl()
        : "") +
      selector("tableLimit", "Starting price per table up to", {
        "": "Any",
        ...Object.fromEntries(
          [6000, 8000, 10000, 12000, 15000, 18000, 20000, 25000, 30000].map(
            (n) => [n, cash(n)],
          ),
        ),
      }) +
      selector("style", "Dining style", {
        "": "All styles",
        chinese: "Chinese",
        western: "Western",
        buffet: "Buffet",
      }) +
      selector("walk", "Maximum walk from MTR", {
        "": "Any distance",
        5: `5 ${translate("Minutes")}`,
        10: `10 ${translate("Minutes")}`,
        15: `15 ${translate("Minutes")}`,
      }) +
      "<small>" +
      t("Walk times are available for a few venues only.") +
      '</small><div class="checks">' +
      checks +
      "</div><small>" +
      t(
        "Enter guests and a budget for cost filters. Add a year to check dated menus.",
      ) +
      '</small><div class="dialog-end">' +
      action("clear", "Clear", null, "outline") +
      '<button class="primary">' +
      t("Apply") +
      icon("check") +
      "</button></div></form>",
  );
}
function about() {
  modal(
    "About this guide",
    "<p>" +
      t(
        "Snapshots of published information. Rates, room layouts and benefits can change. A listing is a lead, not a booking.",
      ) +
      "</p><p>" +
      t(
        "Fit is based on published capacities, menu dates, the budget and MTR access.",
      ) +
      "</p><h3>" +
      t("About the prices") +
      "</h3><p>" +
      t(
        "Rates are in HKD. Table counts round up. Estimates include stated service and selected drinks, with any stated minimum spend as a floor. Unpriced extras, room hire and ceremony fees may apply. Confirm availability and the final total directly.",
      ) +
      "</p><p>" +
      t("Earlier menus are reference prices. No rate guarantees a date.") +
      "</p><h3>" +
      t("Saved") +
      "</h3><p>" +
      t(savedHint) +
      "</p><small>" +
      t("Venue names and menu titles may appear in the original language.") +
      " " +
      t("Some photos require a connection. Open the source for more views.") +
      "</small>",
  );
}
const fields = () => '<div class="assumptions">' + criteria() + "</div>";
const service = (r) =>
  r.service == null
    ? t("Service unknown")
    : r.service
      ? `+ ${r.service}% ${t("service")}`
      : t("Service included");
const minimum = (r) =>
  [
    r.minTables ? `${r.minTables} ${t("tables")}` : "",
    r.minGuests ? `${r.minGuests} ${t("Guests")}` : "",
    r.minSpend ? `${cash(r.minSpend)} ${t("Minimum spend")}` : "",
    r.maxGuests ? `${t("Up to")} ${r.maxGuests} ${t("Guests")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
const basis = (r) =>
  r.seats && r.unit === "table"
    ? `${t("per table of")} ${r.seats}`
    : t(units[r.unit]);
const tiers = (r, tier) =>
  (r.from ? `${t("From")} ` : "") +
  (tier === undefined ? r.prices.map(cash).join(" / ") : cash(r.prices[tier])) +
  " " +
  basis(r);
function budgetLine(rate, cost, room) {
  if (rate.referenceOnly) return t("Expired · reference only");
  if (!settings.guests) return "";
  if (!cost) return t("Table size unknown");
  const fit = roomFit(room, settings.guests, rate, cost);
  const warnings = [];
  if (cost.minimum)
    warnings.push(
      t(
        "Below the published minimum. The estimate uses the minimum billed quantity.",
      ),
    );
  if (cost.exceeds) warnings.push(t("Exceeds package limit"));
  if (!cost.exceeds && !cost.minimum && fit === false)
    warnings.push(t("This room is too small for the selected group."));
  if (fit === undefined) warnings.push(t("Check seating plan"));
  if (settings.budget && cost.high > settings.budget)
    warnings.push(`${t("Over budget")} · ${cash(cost.high - settings.budget)}`);
  return warnings.join(" · ");
}
let tierChoices = {},
  detailMeal = "all";
function choosePrice(key, label, values, selection) {
  return (
    '<label class="field"><span>' +
    t(label) +
    '</span><select data-choice="' +
    key +
    '"><option value="">' +
    t(key === "tier" ? "All tiers" : "No extra drinks") +
    "</option>" +
    values
      .map(
        (price, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === selection ? "selected" : "") +
          ">" +
          cash(price) +
          "</option>",
      )
      .join("") +
    "</select></label>"
  );
}
function rateCard(v, r) {
  const idx = v.rates.indexOf(r);
  const room = r.room
    ? v.rooms.find((x) => x.name === r.room)
    : v.rooms[roomIndex];
  const choice = {
    id: v.id,
    rate: idx,
    ...(room ? { room: v.rooms.indexOf(room) } : {}),
    ...tierChoices[idx],
  };
  const cost = price(r, settings.guests, choice);
  const count =
    r.unit === "table" && cost ? `${cost.count} ${t("tables")} · ` : "";
  const showPrice = r.prices.length > 1 || r.drinks;
  const note = budgetLine(r, cost, room);
  return (
    '<article class="rate" data-rate="' +
    idx +
    '"><div class="terms"><span class="tag">' +
    t(meals[r.meal]) +
    "</span><span>" +
    ratePeriod(r) +
    "</span><h3>" +
    t(r.name) +
    "</h3>" +
    (r.room
      ? `<p>${t(r.room)}</p>`
      : room
        ? "<p>" +
          t("Venue-wide menu. Confirm it applies to this room.") +
          "</p>"
        : "") +
    '<p class="menu-price">' +
    tiers(r) +
    " · " +
    service(r) +
    "</p>" +
    (minimum(r) ? `<p>${t("Minimum booking")} · ${minimum(r)}</p>` : "") +
    (r.includes ? `<p>${t(r.includes)}</p>` : "") +
    (r.until
      ? `<small>${t("Rates valid until")} ${html(r.until)}</small>`
      : "") +
    link(v.sources[r.source], t("See menu")) +
    "</div>" +
    '<div class="quote">' +
    (showPrice
      ? '<div class="choices">' +
        (r.prices.length > 1
          ? choosePrice("tier", "Tier", r.prices, choice.tier)
          : "") +
        (r.drinks
          ? choosePrice("drink", "Drinks", r.drinks, choice.drink)
          : "") +
        "</div>"
      : "") +
    "<small>" +
    count +
    t(cost ? "Menu estimate" : "Menu price") +
    "</small><strong>" +
    presentRate(r, cost, choice) +
    "</strong>" +
    (note ? `<small class="warning">${note}</small>` : "") +
    compareButton(choice) +
    "</div></article>"
  );
}
function packages(v) {
  const room = v.rooms[roomIndex];
  const matches = (v.rates ?? []).filter(
    (r) =>
      (!room || !r.room || room.name === r.room) &&
      (detailMeal === "all" ||
        sessionRates(v, detailMeal, room?.name, {
          includeReferences: true,
        }).includes(r)),
  );
  const content = matches.length
    ? matches.map((r) => rateCard(v, r)).join("")
    : "<p>" +
      t(
        "No published rate for this selection. Ask about private use and minimum spend.",
      ) +
      "</p>" +
      compareButton({ id: v.id, ...(room ? { room: roomIndex } : {}) });
  return (
    '<div class="section-title"><h2>' +
    t("Menu & pricing") +
    '</h2><select id="session" aria-label="' +
    t("Meal") +
    '">' +
    options(
      {
        all: "All sessions",
        lunch: "Lunch",
        dinner: "Dinner",
        ceremony: "Ceremony",
      },
      detailMeal,
    ) +
    "</select></div>" +
    fields() +
    "<p>" +
    t(
      settings.guests
        ? "The estimate uses your guest count. Service applies where stated."
        : "Enter a guest count to estimate the total.",
    ) +
    " " +
    t("Drinks and other extras may cost more.") +
    '</p><div class="rates">' +
    content +
    "</div>"
  );
}
function offers(v) {
  return v.offers?.length
    ? "<ul>" + v.offers.map((text) => `<li>${t(text)}</li>`).join("") + "</ul>"
    : t("No public offer verified. Ask about early booking or weekday rates.");
}
function details(v) {
  if (lastVenue !== v.id) {
    roomIndex = -1;
    tierChoices = {};
    lastVenue = v.id;
    detailMeal = "all";
  }
  const room = v.rooms[roomIndex];
  const photoLink = room?.photoSource || v.photoSource || v.sources[0];
  const rooms = v.rooms
    .map(
      (r, i) =>
        '<button class="room" aria-pressed="' +
        (roomIndex === i) +
        '" data-click="room:' +
        i +
        '"><strong>' +
        t(r.name) +
        "</strong><span>" +
        capacity(r) +
        "</span>" +
        (r.notes ? `<small>${t(r.notes)}</small>` : "") +
        (r.max < settings.guests
          ? `<small class="warning">${t("Below guest count")}</small>`
          : "") +
        "</button>",
    )
    .join("");
  root.innerHTML =
    '<div class="toolbar"><a href="#' +
    lastList +
    '">' +
    icon("back") +
    t(lastList === "map" ? "Back to map" : "Back to results") +
    "</a>" +
    bookmark(v) +
    "</div>" +
    '<section class="overview"><div class="showcase"></div>' +
    '<div class="intro"><div class="venue-heading"><span class="tag">' +
    t(types[v.type]) +
    "</span>" +
    profileLinks(v) +
    "</div><h1>" +
    names(v) +
    '</h1><div class="eyeline">' +
    icon("pin") +
    locationLine(v) +
    "</div>" +
    (v.notes ? `<p>${t(v.notes)}</p>` : "") +
    '<div class="shortcuts">' +
    action("jump:packages", "See packages", "rows", "primary") +
    action("jump:location", "Show on map", "map", "outline") +
    "</div></div></section>" +
    inspiration(v) +
    '<section class="block" id="rooms"><div class="section-title"><h2>' +
    t("Room options") +
    " <small>" +
    v.rooms.length +
    "</small></h2>" +
    action(
      "room:-1",
      "All rooms",
      null,
      "outline",
      `aria-pressed="${roomIndex === -1}"`,
    ) +
    '</div><div class="rooms">' +
    rooms +
    "</div></section>" +
    '<section class="block" id="packages">' +
    packages(v) +
    "</section>" +
    '<section class="block offers"><h2>' +
    t("Discounts & offers") +
    "</h2>" +
    offers(v) +
    "<p>" +
    t(
      "Check event dates and booking deadlines. Offers are excluded from the estimate.",
    ) +
    "</p>" +
    link(v.sources[0], t("Venue details")) +
    (v.offers?.length
      ? v.sources
          .slice(1)
          .filter((s) => /offer|promo|benefit|privilege/i.test(s))
          .map((url) =>
            link(
              url,
              t("More offers and conditions") +
                " · " +
                html(new URL(url).hostname),
            ),
          )
          .join("")
      : "") +
    "</section>" +
    '<section class="block solo" id="location"><div class="section-title"><h2>' +
    t("Access & location") +
    '</h2><a href="#map">' +
    icon("map") +
    t("All locations") +
    "</a></div><p>" +
    t(v.district) +
    " · " +
    locationLine(v) +
    "</p>" +
    mapShell(t, icon) +
    "<small>" +
    t("Locations are approximate. Check the venue address before travelling.") +
    "</small></section>" +
    '<section class="block sources"><h2>' +
    t("Sources & galleries") +
    "</h2><p>" +
    t(
      "Official terms and venue pages take priority over directory estimates. Check the room, date, service charge and drinks before booking.",
    ) +
    " " +
    t("Floor plans and photos may show optional decorations.") +
    "</p>" +
    [
      ...new Set([
        ...v.sources,
        photoLink,
        ...photosFor(v).map((item) => item.source),
      ]),
    ]
      .map((url, i) => {
        const labels = [
          ...new Set(
            (v.rates ?? [])
              .filter((r) => v.sources[r.source] === url)
              .map((r) => t(meals[r.meal])),
          ),
        ].join(" / ");
        return link(
          url,
          i +
            1 +
            " &nbsp; " +
            (labels ||
              t(url === v.photoSource ? "Photo source" : "More details")) +
            " · " +
            html(new URL(url).hostname.replace(/^www\./, "")) +
            (/\.pdf/i.test(url) ? " · PDF" : ""),
        );
      })
      .join("") +
    "</section>" +
    foot();
  renderGallery($(".showcase"), v, room);
  startMap([{ v, rates: v.rates ?? [] }], true);
}

function validChoice(c) {
  const v = places.get(c?.id);
  if (!v) return false;
  const r = v.rates?.[c.rate];
  for (const [key, items] of Object.entries({
    rate: v.rates,
    room: v.rooms,
    tier: r?.prices,
    drink: r?.drinks,
  })) {
    if (
      c[key] !== undefined &&
      (!Number.isInteger(c[key]) || c[key] < 0 || items?.[c[key]] == null)
    )
      return false;
  }
  return !r?.room || c.room === undefined || v.rooms[c.room].name === r.room;
}
function restoreCompare(value) {
  return Array.isArray(value) ? value.filter(validChoice).slice(0, 4) : [];
}
function changeCompare(values) {
  compared = restoreCompare(values);
  writePreference("compare", compared);
  if (route()[0] === "compare" && route()[1])
    history.replaceState(null, "", "#compare");
  header();
  for (const b of document.querySelectorAll("[data-pick]"))
    b.outerHTML = compareButton(JSON.parse(b.dataset.pick));
  if (route()[0] === "compare") compareView();
}
function toggleCompare(pick) {
  const items = compared.filter((item) => !sameOption(item, pick));
  if (items.length === compared.length) {
    if (items.length === 4) {
      toast("Choose up to four options.");
      return;
    }
    items.push(pick);
  }
  changeCompare(items);
}
function compareView() {
  root.innerHTML =
    '<div class="subhead"><h1>' +
    t("Compare options") +
    '</h1><a href="#browse">' +
    icon("plus") +
    t("Add another option") +
    "</a></div>";
  if (!compared.length) {
    root.innerHTML += empty(
      "No options selected",
      "Pick up to four options from the listings or a room page.",
    );
    return;
  }
  const entries = compared.map((opt, i) => {
    const v = places.get(opt.id);
    const r = v.rates?.[opt.rate];
    const cost = r ? price(r, settings.guests, opt) : null;
    const room =
      v.rooms[opt.room] ??
      (r?.room ? v.rooms.find((h) => h.name === r.room) : undefined);
    return { v, r, room, cost, opt, i };
  });
  const cols = entries
    .map(
      ({ v, i, room }) =>
        '<th scope="col"><a href="#venue/' +
        v.id +
        '">' +
        photo(v, room, { small: true }) +
        names(v) +
        "</a>" +
        action(`remove:${i}`, "Remove", "cross", "plain") +
        "</th>",
    )
    .join("");
  const row = (title, get, always = false) => {
    const values = entries.map(get);
    if (!always && difference && new Set(values).size === 1) return "";
    return (
      '<tr><th scope="row">' +
      t(title) +
      "</th>" +
      values.map((value) => `<td>${value || "—"}</td>`).join("") +
      "</tr>"
    );
  };
  const pricing = (label, fn, always) =>
    row(label, (e) => (e.r ? fn(e) : t("Quote needed")), always);
  root.insertAdjacentHTML(
    "beforeend",
    '<div class="compare-tools">' +
      fields() +
      '<label class="check"><input id="diff" type="checkbox" ' +
      (difference ? "checked" : "") +
      ">" +
      t("Show differences") +
      "</label>" +
      action("copy", "Copy link", "share", "outline") +
      action("print", "Print", null, "outline") +
      "</div><p>" +
      t("Earlier menus are reference prices. No rate guarantees a date.") +
      '</p><div class="comparison"><table><thead><tr><th scope="col">' +
      t("Venues") +
      "</th>" +
      cols +
      "</tr></thead><tbody>" +
      pricing(
        settings.guests ? "Estimate" : "Published price",
        ({ r, cost, opt }) =>
          "<strong>" +
          presentRate(r, cost, opt) +
          "</strong><small>" +
          ratePeriod(r) +
          "</small>",
        true,
      ) +
      row("Documented décor", ({ v }) =>
        v.decor
          ? `<strong>${t(evidenceLabels[v.decor.kind])}</strong><small>${v.decor.colors.map((c) => t(colours[c])).join(" · ")}</small>`
          : "—",
      ) +
      row(
        "Seen in photos",
        ({ v }) =>
          observed
            .get(v.id)
            .map((c) => t(colours[c]))
            .join(" · ") || "—",
      ) +
      row("Location", ({ v }) => locationLine(v)) +
      row("Selected room", ({ room }) =>
        room ? t(room.name) : t("Any room"),
      ) +
      row("Seated capacity", ({ room }) => capacity(room)) +
      pricing("Meal", ({ r }) => `${t(meals[r.meal])} · ${t(r.name)}`) +
      pricing("Menu price", ({ r, opt }) => tiers(r, opt.tier)) +
      pricing("Drinks", ({ r, opt }) =>
        opt.drink !== undefined
          ? `${cash(r.drinks[opt.drink])} ${basis(r)}`
          : "",
      ) +
      pricing(
        "Known charges",
        ({ r, cost }) =>
          (cost && r.unit === "table"
            ? `${cost.count} ${t("tables")} · `
            : "") + service(r),
      ) +
      pricing("Minimum booking", ({ r }) => minimum(r)) +
      pricing(
        "Check package",
        ({ r, cost, room }) =>
          `<span class="warning">${budgetLine(r, cost, room)}</span>`,
      ) +
      pricing("Service & inclusions", ({ r }) =>
        r.includes ? t(r.includes) : "",
      ) +
      row("Discounts & offers", ({ v }) => offers(v)) +
      row("More details", ({ v }) => (v.notes ? t(v.notes) : "")) +
      row(
        "Sources & galleries",
        ({ v, r }) =>
          link(v.sources[r?.source ?? 0], t(r ? "See menu" : "Venue website")),
        true,
      ) +
      "</tbody></table></div>" +
      foot(),
  );
}
async function shareComparison() {
  const hash =
    "#compare/" +
    encodeURIComponent(
      JSON.stringify({
        items: compared.map(({ id, room, rate, tier, drink }) => ({
          id,
          room,
          rate,
          tier,
          drink,
        })),
      }),
    );
  const url = location.href.split("#")[0] + hash;
  try {
    await navigator.clipboard.writeText(url);
    toast("Link copied");
  } catch {
    modal(
      "Comparison link",
      '<input value="' +
        html(url) +
        '" readonly aria-label="' +
        t("Comparison link") +
        '">',
    );
    sheet.querySelector("input").select();
  }
}
function setLocale() {
  document.documentElement.lang = locale;
  document.title = translate("Hong Kong wedding venues");
}
function paint() {
  disposeListings?.();
  disposeListings = undefined;
  const [page, id] = route();
  activeMap?.destroy();
  activeMap = undefined;
  setLocale();
  header();
  if (page === "venue" && places.has(id)) details(places.get(id));
  else if (page === "compare") compareView();
  else {
    lastList = ["list", "map", "saved"].includes(page) ? page : "browse";
    listings(lastList);
  }
}
function updateFilters() {
  visibleCards = 0;
  mapState = createMapState(mapState);
  paint();
}
function reset() {
  Object.assign(settings, defaults);
  mapState.bestMatch = false;
  if (!["list", "browse", "map", ""].includes(route()[0]))
    location.hash = "browse";
  updateFilters();
}
function navigate() {
  if (sheet.open) sheet.close();
  const [page, id] = route();
  const leavingResults = !!$("#results");
  if (leavingResults) scrolled = window.scrollY;
  if (page === "compare" && id) {
    try {
      const input = JSON.parse(decodeURIComponent(id));
      const items = restoreCompare(input.items);
      if (items.length) {
        compared = items;
      }
    } catch {
      toast("Check package");
    }
  }
  const back = page === lastList || (!page && lastList === "browse");
  if (!back && page !== "venue" && page !== "compare") visibleCards = 0;
  paint();
  root.focus({ preventScroll: true });
  window.scrollTo(0, back ? scrolled : 0);
  if (page !== "venue" && page !== "compare") scrolled = 0;
}
function updateBookmarks() {
  header();
  activeMap?.refresh();
  if (route()[0] === "saved") {
    paint();
    return;
  }
  for (const button of document.querySelectorAll(".bookmark")) {
    const v = places.get(button.dataset.click.split(":")[1]);
    button.outerHTML = bookmark(v);
  }
}
let reads = 0;
async function sync() {
  if (saving) return;
  const seq = ++reads;
  try {
    const ids = await loadSaved();
    if (seq !== reads) return;
    saved = ids;
    bookmarkError = false;
  } catch {
    if (seq !== reads) return;
    bookmarkError = true;
    toast("Bookmarks unavailable. Check access or try again.");
  }
  updateBookmarks();
}
async function toggleSave(id) {
  if (saving || readOnly) return;
  reads++;
  saving = true;
  const add = !saved.has(id);
  for (const button of document.querySelectorAll(".bookmark"))
    button.disabled = true;
  try {
    saved = await saveVenue(id, add);
    bookmarkError = false;
    toast(add ? savedLabel : "Bookmark removed");
  } catch (e) {
    toast(
      e.message === "forbidden"
        ? workspace
          ? "No edit access or space unavailable."
          : "No edit access or event unavailable."
        : "Save failed. Please try again.",
    );
  } finally {
    saving = false;
    updateBookmarks();
  }
}
function compareSaved() {
  const rows = getMatches(true);
  if (rows.length > 4) {
    toast("Select up to four saved venues to compare.");
    return;
  }
  changeCompare(
    rows.map(({ v, first }) => ({
      id: v.id,
      ...(first ? { rate: v.rates.indexOf(first.rate) } : {}),
    })),
  );
  location.hash = "compare";
}
function currentVenue() {
  return places.get(route()[1]);
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-click]");
  if (!button) return;
  const [method, id] = button.dataset.click.split(":");
  switch (method) {
    case "tone": {
      if (sheet.contains(button)) {
        const selected = [
          ...sheet.querySelectorAll(".colour-option[data-click]"),
        ];
        for (const choice of selected) {
          if (!id) choice.setAttribute("aria-pressed", choice === selected[0]);
          else if (choice === button)
            choice.setAttribute(
              "aria-pressed",
              choice.getAttribute("aria-pressed") !== "true",
            );
        }
        const active = selected
          .slice(1)
          .filter((c) => c.getAttribute("aria-pressed") === "true");
        selected[0].setAttribute("aria-pressed", !active.length);
        if (!id) sheet.querySelector("#listed").checked = false;
        sheet.querySelector(".selection").textContent =
          active.map((c) => c.textContent).join(" · ") ||
          translate("All colours");
        break;
      }
      const current = settings.themes;
      settings.themes = !id
        ? []
        : current.includes(id)
          ? current.filter((c) => c !== id)
          : [...current, id];
      if (!id) settings.listedOnly = false;
      refreshColours('[data-click="' + button.dataset.click + '"]');
      break;
    }
    case "example": {
      const v = currentVenue();
      const sample = coverSet(v).find((pic) => pic.colors?.includes(id));
      if (sample) openPhotos(v, undefined, sample.url);
      break;
    }
    case "close":
      sheet.close();
      break;
    case "map-all":
      sheet.close();
      Object.assign(settings, defaults);
      mapState = {
        ...createMapState({ mode: mapState.mode, rail: mapState.rail }),
        fitted: true,
      };
      visibleCards = 0;
      paint();
      break;
    case "map-info":
      mapInfo();
      break;
    case "about":
      about();
      break;
    case "sort":
      openSort(sheet, modal, mapSort(), t, icon, (sort) =>
        sortCoverage(getMatches(route()[0] === "saved", { ...settings, sort })),
      );
      break;
    case "reverse":
      settings.sort = mapSort().sort;
      settings.direction = settings.direction === "asc" ? "desc" : "asc";
      applyOrder("reverse");
      break;
    case "filters":
      filterPanel();
      break;
    case "reset":
      sheet.close();
      reset();
      break;
    case "clear": {
      for (const box of sheet.querySelectorAll("input")) {
        if (box.type === "number") box.value = "";
        else box.checked = false;
      }
      sheet.querySelector('[data-click="tone"]')?.click();
      for (const input of sheet.querySelectorAll("select"))
        input.value = defaults[input.dataset.field];
      break;
    }
    case "save":
      toggleSave(id);
      break;
    case "compare":
      toggleCompare(JSON.parse(button.dataset.pick));
      break;
    case "compare-saved":
      compareSaved();
      break;
    case "remove":
      changeCompare(compared.filter((_, i) => i !== Number(id)));
      break;
    case "copy":
      shareComparison();
      break;
    case "print":
      window.print();
      break;
    case "map-options":
      mapOptions();
      break;
    case "zoom":
      sheet.close();
      activeMap.zoom(id);
      break;
    case "rail":
      sheet.close();
      activeMap.toggleRail();
      break;
    case "view": {
      sheet.close();
      if (id === mapState.mode) return;
      if (mapState.drawer === 2) mapState.drawer = 1;
      mapState.mode = id;
      mapState.scroll = undefined;
      if (mapState.numbered || mapState.scope) mapState.cam = undefined;
      paint();
      $(
        "#head .map-views [aria-pressed=true], .map-bar [data-click=map-options]",
      ).focus({ preventScroll: true });
      break;
    }
    case "quick": {
      const field = mapState.mode === "prices" ? "meal" : "type";
      settings[field] = id;
      if (field === "meal" && priceMeals[settings.sort]) {
        const perTable =
          settings.sort.endsWith("Table") || settings.sort === "ceremony";
        settings.sort = perTable ? id + "Table" : id;
      }
      updateFilters();
      break;
    }
    case "number":
      sheet.close();
      mapState.numbered = !mapState.numbered;
      updateFilters();
      break;
    case "room": {
      roomIndex = Number(id);
      paint();
      const focus = document.querySelector(".room[aria-pressed=true]");
      focus?.focus({ preventScroll: true });
      break;
    }
    case "jump":
      document.getElementById(id).scrollIntoView();
      break;
    case "photo":
      openPhotos(places.get(id));
      break;
  }
});
function applyOrder(button) {
  visibleCards = 0;
  if (mapState.numbered) mapState = createMapState(mapState);
  mapState.scroll = undefined;
  if (route()[0] === "map") paint();
  else results();
  $('[data-click="' + button + '"]')?.focus({ preventScroll: true });
}
sheet.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "sort-form") {
    const data = new FormData(e.target);
    settings.sort = data.get("sort");
    mapState.bestMatch = settings.sort === "fit";
    settings.direction = data.get("direction") ?? "asc";
    if (data.has("count")) {
      settings.guests = Number(data.get("count"));
      const guestField = root.querySelector('[data-field="guests"]');
      if (guestField) guestField.value = String(settings.guests);
    }
    sheet.close();
    applyOrder("sort");
    return;
  }
  for (const el of sheet.querySelectorAll("select"))
    settings[el.dataset.field] = el.value;
  for (const el of e.target.querySelectorAll("input[type=number]"))
    settings[el.dataset.field] = el.value ? Number(el.value) : "";
  for (const el of e.target.querySelectorAll("input[name]"))
    settings[el.name] = el.checked && applies(el.name);
  const listed = e.target.querySelector("#listed");
  if (listed) {
    settings.themes = Array.from(
      e.target.querySelectorAll('[data-click^="tone:"][aria-pressed=true]'),
      (el) => el.dataset.click.split(":")[1],
    );
    settings.listedOnly = listed.checked;
  }
  settings.sort = compatibleSort(settings.sort, settings.meal, settings.guests);
  sheet.close();
  updateFilters();
});
document.addEventListener(
  "toggle",
  (e) => {
    if (e.target.matches(".palette") && e.target.isConnected)
      paletteOpen = e.target.open;
  },
  true,
);
document.addEventListener("input", (e) => {
  if (e.target.id !== "search") return;
  settings.query = e.target.value;
  mapState = createMapState(mapState);
  visibleCards = 0;
  results();
});
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.matches(".language select")) {
    sheet.close();
    locale = el.value;
    writePreference("language", locale);
    if (shared) {
      stopInstallSuggestion?.();
      stopInstallSuggestion = suggestInstall(locale);
    }
    paint();
    return;
  }
  if (sheet.contains(el)) {
    if (el.type === "number") {
      const values = Object.fromEntries(
        Array.from(sheet.querySelectorAll("input[type=number]"), (input) => [
          input.dataset.field,
          input.value,
        ]),
      );
      for (const box of sheet.querySelectorAll(".checks input"))
        box.disabled = !applies(box.name, values);
    }
    return;
  }
  if (el.id === "listed") {
    settings.listedOnly = el.checked;
    refreshColours("#listed");
    return;
  }
  if (el.id === "diff") {
    difference = el.checked;
    compareView();
    return;
  }
  if (el.id === "session") {
    detailMeal = el.value;
    $("#packages").innerHTML = packages(currentVenue());
    return;
  }
  if (el.dataset.choice) {
    const article = el.closest("[data-rate]");
    const index = Number(article.dataset.rate);
    tierChoices[index] ??= {};
    const entry = tierChoices[index];
    if (el.value === "") delete entry[el.dataset.choice];
    else entry[el.dataset.choice] = Number(el.value);
    const v = currentVenue();
    article.outerHTML = rateCard(v, v.rates[index]);
    return;
  }
  const k = el.dataset.field;
  if (!k) return;
  const numeric = ["guests", "budget", "year"].includes(k);
  if (numeric && !el.checkValidity()) {
    el.value = settings[k];
    return;
  }
  settings[k] = numeric && el.value ? Number(el.value) : el.value;
  settings.sort = compatibleSort(settings.sort, settings.meal, settings.guests);
  if (numeric) {
    for (const key of Object.keys(extraFilters))
      if (!applies(key)) settings[key] = false;

    if ($("#results")) {
      const badge = $(".control-end i");
      const count = [
        ...Object.keys(extraFilters),
        "walk",
        "style",
        "tableLimit",
      ].filter((k) => settings[k]).length;
      if (badge && !count) badge.remove();
      else if (badge) badge.textContent = String(count);
    }
  }
  if ($("#results")) {
    visibleCards = 0;
    mapState = createMapState(mapState);
    results();
  } else paint();
});
function retryCover(image) {
  if (!(image instanceof HTMLImageElement) || !image.dataset.venue) return;
  if (image.hasAttribute("srcset")) {
    image.removeAttribute("srcset");
    return;
  }
  // A publisher can block a cover while other sources still work.
  const urls = coverSet(places.get(image.dataset.venue));
  const src = image.getAttribute("src");
  const index = urls.findIndex(
    (item) => item.url === src || photoPath(item.url) === src,
  );
  if (index < 0) {
    image.remove();
    return;
  }
  if (src !== urls[index].url && navigator.onLine) {
    image.src = urls[index].url;
    return;
  }
  const next = urls[index + 1];
  if (
    next &&
    index < 2 &&
    (navigator.onLine || photoPath(next.url) !== next.url)
  )
    image.src = photoPath(next.url);
  else image.remove();
}
document.addEventListener("error", (e) => retryCover(e.target), true);
document.addEventListener(
  "load",
  (e) => {
    const image = e.target;
    if (!(image instanceof HTMLImageElement) || !image.dataset.venue) return;
    const picture = image.closest(".picture");
    if (!picture) return;
    picture.classList.add("loaded");
    const src = image.getAttribute("src");
    const entry = galleryItems
      .get(image.dataset.venue)
      .find((item) => item.url === src || photoPath(item.url) === src);
    if (entry)
      picture.querySelector(".image-label").textContent = creditText(entry);
  },
  true,
);
let stopInstallSuggestion = shared ? suggestInstall(locale) : undefined;
history.scrollRestoration = "manual";
phoneMap.addEventListener("change", () => {
  if (route()[0] !== "map") return;
  if (sheet.querySelector(".map-options")) sheet.close();
  paint();
});
window.addEventListener("hashchange", navigate);
window.addEventListener("focus", sync);
window.addEventListener("storage", sync);
compared = restoreCompare(readPreference("compare", []));
navigate();
sync();
