const batchSize = 24;
const coverCount = 6;

// The catalogue is already in the page. Only cover images need a head start.
export function mountListings(
  grid,
  rows,
  { render, cover, restored, onCount, onCoverError },
) {
  let cursor = 0;
  let stopped = false;
  const pending = new Map();
  const canObserve = typeof IntersectionObserver !== "undefined";
  const connection = navigator.connection;
  const canPrefetch =
    canObserve &&
    !connection?.saveData &&
    !["slow-2g", "2g"].includes(connection?.effectiveType);

  function watch(callback, distance) {
    return new IntersectionObserver(
      (entries) => {
        if (stopped || !grid.isConnected || cursor >= rows.length) return;
        const last = grid.lastElementChild;
        if (
          entries.some((entry) => entry.isIntersecting && entry.target === last)
        )
          callback();
      },
      { rootMargin: `0px 0px ${distance}px 0px` },
    );
  }

  const warm = canPrefetch ? watch(prefetch, 2200) : undefined;
  const load = canObserve ? watch(() => append(batchSize), 800) : undefined;

  function prefetch() {
    warm.disconnect();
    for (const row of rows.slice(cursor, cursor + coverCount)) {
      const preview = cover(row);
      if (!preview || pending.has(preview.src)) continue;
      const { src, srcset } = preview;
      const image = new Image();
      image.referrerPolicy = "no-referrer";
      image.decoding = "async";
      image.fetchPriority = "low";
      pending.set(src, image);
      if (srcset) image.srcset = srcset;
      image.src = src;
    }
  }

  function append(count) {
    warm?.disconnect();
    load?.disconnect();
    // Parse into an inert template so a prefetched image can move straight
    // into its card, even when a publisher won't cache a second request.
    const batch = document.createElement("template");
    const next = rows.slice(cursor, cursor + count);
    batch.innerHTML = next.map(render).join("");
    if (pending.size) {
      for (const placeholder of batch.content.querySelectorAll(
        "img[data-venue]",
      )) {
        const src = placeholder.getAttribute("src");
        const ready = pending.get(src);
        if (!ready) continue;
        if (ready.complete && !ready.naturalWidth) {
          onCoverError(placeholder);
          continue;
        }
        pending.delete(src);
        ready.alt = placeholder.alt;
        ready.dataset.venue = placeholder.dataset.venue;
        if (ready.naturalWidth)
          placeholder.parentElement.classList.add("loaded");
        placeholder.replaceWith(ready);
      }
      pending.clear();
    }
    grid.append(batch.content);
    cursor += next.length;
    onCount(cursor);
    if (cursor < rows.length) {
      warm?.observe(grid.lastElementChild);
      load.observe(grid.lastElementChild);
    }
  }

  append(canObserve ? Math.max(batchSize, restored) : rows.length);
  return () => {
    stopped = true;
    warm?.disconnect();
    load?.disconnect();
    pending.clear();
  };
}
