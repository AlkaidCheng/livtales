import { colours, orderPhotos, publisher } from "./decor.js";
import galleries from "./data/galleries.json";

const files = globalThis.venueFiles ?? {};

export function photoPath(url, filesByUrl = files, location = window.location) {
  const file = filesByUrl[url];
  return file ? localPath(file, location) : url;
}

function localPath(file, location) {
  if (
    !/^\/venues(?:\/[a-f0-9-]+)?\/?$/iu.test(location.pathname) ||
    location.protocol === "file:"
  )
    return "photos/" + file;
  const query = new URLSearchParams(location.search);
  query.set("photo", file);
  return "?" + query.toString();
}

// The original remains the fallback for a missing preview and the full viewer.
export function previewSet(
  url,
  layout,
  filesByUrl = files,
  location = window.location,
) {
  const file = filesByUrl[url];
  if (!file) return "";
  const preview = (width) =>
    localPath(file.replace(".webp", `-${width}.webp`), location);
  const low = preview(320);
  if (layout === "small" || navigator.connection?.saveData) return `${low} 1x`;
  if (layout === "gallery") return `${preview(640)} 1x`;
  return `${low} 1x, ${preview(640)} 2x`;
}

function setPhoto(img, url, onFailure, previews) {
  img.referrerPolicy = "no-referrer";
  const src = photoPath(url);
  img.onerror = () => {
    if (img.hasAttribute("srcset")) img.removeAttribute("srcset");
    else if (src !== url && img.getAttribute("src") === src && navigator.onLine)
      img.src = url;
    else onFailure();
  };
  if (previews) img.srcset = previews;
  img.src = src;
}

// A selected room takes the first position. A venue-wide photo never inherits a room label.
export function photosFor(venue, room) {
  const photos = new Map();
  function add(item) {
    if (!item.url) return;
    const existing = photos.get(item.url);
    if (!existing || (!existing.room && item.room)) photos.set(item.url, item);
  }
  add({
    url: venue.photo,
    source: venue.photoSource ?? venue.sources[0],
    room: venue.photoRoom,
    colors: venue.photoColors,
    date: venue.photoDate,
    caption: venue.photoCaption,
  });
  for (const hall of venue.rooms)
    add({
      url: hall.photo,
      source: hall.photoSource ?? venue.photoSource ?? venue.sources[0],
      room: hall.name,
      colors: hall.photoColors,
    });
  for (const item of galleries[venue.id] ?? []) add(item);
  // Prefer offline copies and identified rooms. For otherwise equal photos
  // show newer dated sources first, retaining the catalogue order for ties.
  const items = [...photos.values()].sort(
    (a, b) =>
      Number(!!files[b.url]) - Number(!!files[a.url]) ||
      Number(!!b.room) - Number(!!a.room) ||
      (b.date ?? "").localeCompare(a.date ?? ""),
  );
  return room ? orderPhotos(items, room) : items;
}

// Native horizontal scrolling handles trackpads, momentum and touch. Arrow keys
// move one frame at a time. Updating the caption never interrupts a swipe.
export function mountGallery(
  host,
  items,
  { start = 0, full = false, open, t, title, icon, fallback, source },
) {
  const make = (tag, cls, parent) => {
    const node = document.createElement(tag);
    node.className = cls;
    parent.append(node);
    return node;
  };
  const button = (cls, label, parent, handler) => {
    const node = make("button", cls, parent);
    node.type = "button";
    node.setAttribute("aria-label", label);
    node.onclick = handler;
    return node;
  };
  const figure = make("div", full ? "album large" : "album", host);
  figure.setAttribute("aria-label", title);
  figure.setAttribute("role", "region");
  const rail = make("div", "rail", figure);
  const track = make("div", "slides", rail);
  const controls = make("div", "album-controls", rail);
  const caption = make("div", "credit", figure);
  const meta = make("div", "credit-meta", caption);
  const info = make("strong", "credit-name", meta);
  const tags = make("span", "credit-tones", meta);
  const origin = make("div", "credit-origin", caption);
  const counter = make("span", "counter", caption);
  counter.setAttribute("aria-live", "polite");
  const link = make("a", "textlink", origin);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const date = make("time", "credit-date", origin);
  const strip = full ? make("div", "filmstrip", figure) : null;
  const frames = [];
  let index = 0;
  const previous = button("back-photo", t("Previous photo"), controls, () =>
    go(index - 1),
  );
  const next = button("next-photo", t("Next photo"), controls, () =>
    go(index + 1),
  );
  previous.innerHTML = icon("back");
  next.innerHTML = icon("next");
  function show(n) {
    index = n;
    const frame = frames[index];
    const multi = frames.length > 1;
    figure.classList.toggle("multiple", multi);
    controls.hidden = !multi;
    if (strip) strip.hidden = !multi;
    if (!frame) {
      track.innerHTML = fallback;
      info.textContent = t("Illustration");
      tags.textContent = "";
      date.hidden = true;
      link.removeAttribute("aria-label");
      counter.textContent = "";
      link.textContent = t("View gallery");
      link.href = source;
      return;
    }
    counter.textContent = multi ? index + 1 + " / " + frames.length : "";
    const item = frame.item;
    info.textContent = t(item.room || item.caption || "Room unconfirmed");
    info.title = item.room || title;
    tags.textContent = (item.colors ?? [])
      .map((c) => t(colours[c]))
      .join(" · ");
    link.href = item.source;
    const credit = t(publisher(item.source));
    link.textContent = credit;
    link.insertAdjacentHTML("beforeend", icon("external"));
    link.title = `${t("Photo source")} · ${credit}`;
    link.setAttribute("aria-label", link.title);
    date.hidden = !item.date;
    if (item.date) {
      date.dateTime = item.date;
      date.textContent = `${t("Published")} · ${item.date}`;
    }
    for (const f of frames) {
      if (!full) f.slide.tabIndex = f === frame ? 0 : -1;
      f.thumb?.setAttribute("aria-pressed", String(f === frame));
    }
    if (strip && multi) {
      strip.scrollLeft =
        frame.thumb.offsetLeft -
        (strip.clientWidth - frame.thumb.clientWidth) / 2;
    }
  }
  function go(n, instant = false) {
    if (!frames.length) return;
    show((n + frames.length) % frames.length);
    const slide = frames[index].slide;
    const immediate =
      instant || matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({
      left: slide.offsetLeft,
      behavior: immediate ? "instant" : "smooth",
    });
  }
  function remove(frame) {
    const pos = frames.indexOf(frame);
    if (pos < 0) return;
    const active = frames[index];
    frames.splice(pos, 1);
    frame.slide.remove();
    frame.thumb?.remove();
    if (!frames.length) {
      show(0);
      return;
    }
    const selected =
      active === frame
        ? Math.min(pos, frames.length - 1)
        : frames.indexOf(active);
    go(selected, true);
  }
  items.forEach((item, i) => {
    const label = [
      title,
      t(item.room || item.caption || "Room unconfirmed"),
      t(publisher(item.source)),
      i + 1,
    ].join(" · ");
    const slide = full
      ? make("div", "slide", track)
      : button("slide", t("View full photo") + " · " + label, track, () =>
          open(item.url),
        );
    const img = make("img", "", slide);
    const frame = { item, slide };
    frames.push(frame);
    if (strip) {
      frame.thumb = button("thumbnail", label, strip, () =>
        go(frames.indexOf(frame)),
      );
      frame.thumb.title = label;
      const miniature = make("img", "", frame.thumb);
      miniature.alt = "";
      miniature.loading = "lazy";
      setPhoto(
        miniature,
        item.url,
        () => miniature.remove(),
        previewSet(item.url, "small"),
      );
    }
    img.alt = label;
    img.decoding = "async";
    img.loading = i < 2 || i === start ? "eager" : "lazy";
    img.draggable = false;
    setPhoto(
      img,
      item.url,
      () => remove(frame),
      full ? "" : previewSet(item.url, "gallery"),
    );
  });
  show(0);
  if (start) go(start, true);
  track.addEventListener(
    "scroll",
    () => {
      if (!frames.length || !track.clientWidth) return;
      const step = frames[1]?.slide.offsetLeft || track.clientWidth;
      const nearest = Math.min(
        frames.length - 1,
        Math.max(0, Math.round(track.scrollLeft / step)),
      );
      if (index !== nearest) show(nearest);
    },
    { passive: true },
  );
  figure.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(index + (e.key === "ArrowRight" ? 1 : -1));
  });
  return figure;
}
