import galleries from "./data/galleries.json";

const files = globalThis.venueFiles ?? {};

export function photoPath(url, filesByUrl = files, location = window.location) {
  const file = filesByUrl[url];
  if (!file) return url;
  if (!/^\/venues\/[a-f0-9-]+\/?$/iu.test(location.pathname))
    return "photos/" + file;
  const query = new URLSearchParams(location.search);
  query.set("photo", file);
  return "?" + query.toString();
}

function setPhoto(img, url, onFailure) {
  img.referrerPolicy = "no-referrer";
  const src = photoPath(url);
  img.onerror = () => {
    if (src !== url && img.getAttribute("src") === src && navigator.onLine)
      img.src = url;
    else onFailure();
  };
  img.src = src;
}

// A selected room takes the first position. A venue-wide photo never inherits a room label.
export function photosFor(venue, room) {
  const photos = new Map();
  const add = (url, source, roomName) => {
    if (!url) return;
    const old = photos.get(url);
    if (!old || (!old.room && roomName))
      photos.set(url, { url, source, room: roomName });
  };
  add(venue.photo, venue.photoSource ?? venue.sources[0]);
  for (const hall of venue.rooms)
    add(
      hall.photo,
      hall.photoSource ?? venue.photoSource ?? venue.sources[0],
      hall.name,
    );
  for (const entry of galleries[venue.id] ?? [])
    add(entry.url, entry.source, entry.room);
  const items = [...photos.values()].sort(
    (a, b) => Number(!!files[b.url]) - Number(!!files[a.url]),
  );
  if (room)
    items.sort(
      (a, b) => Number(b.room === room.name) - Number(a.room === room.name),
    );
  return items;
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
  const info = make("span", "credit-name", caption);
  const counter = make("span", "counter", caption);
  counter.setAttribute("aria-live", "polite");
  const link = make("a", "textlink", caption);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.innerHTML = t("Photo source") + icon("external");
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
      counter.textContent = "";
      link.textContent = t("View gallery");
      link.href = source;
      return;
    }
    counter.textContent = multi ? index + 1 + " / " + frames.length : "";
    info.textContent = frame.item.room ? t(frame.item.room) : title;
    link.href = frame.item.source;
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
    const label =
      title + " · " + (item.room ? t(item.room) + " · " : "") + (i + 1);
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
      const miniature = make("img", "", frame.thumb);
      miniature.alt = "";
      setPhoto(miniature, item.url, () => miniature.remove());
    }
    img.alt = label;
    img.decoding = "async";
    img.loading = i < 2 || i === start ? "eager" : "lazy";
    img.draggable = false;
    setPhoto(img, item.url, () => remove(frame));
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
