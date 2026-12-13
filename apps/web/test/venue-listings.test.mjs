// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest";
import { mountListings } from "../venues/listings.js";

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function browse({ saveData = false, observe = true } = {}) {
  const observers = [];
  const covers = [];
  class Watch {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe(node) {
      this.target = node;
    }
    disconnect() {
      this.target = null;
    }
    enter(node = this.target) {
      this.callback([{ target: node, isIntersecting: true }]);
    }
  }
  vi.stubGlobal("IntersectionObserver", observe ? Watch : undefined);
  vi.stubGlobal("navigator", { connection: { saveData } });
  const grid = document.createElement("section");
  document.body.append(grid);
  const onCount = vi.fn();
  const onCoverError = vi.fn((img) => img.remove());
  const rows = Array.from({ length: 51 }, (_, i) => i);
  const cover = (i) => `/cover/${i}.webp`;
  vi.stubGlobal("Image", function Image() {
    const img = document.createElement("img");
    covers.push(img);
    return img;
  });
  const stop = mountListings(grid, rows, {
    restored: 0,
    cover: (i) => ({ src: cover(i), srcset: `/tiny/${i}.webp 1x` }),
    render: (i) =>
      `<article><img data-venue="${i}" src="${cover(i)}"></article>`,
    onCount,
    onCoverError,
  });
  return { observers, grid, covers, onCount, onCoverError, stop };
}

describe("automatic venue results", () => {
  it("warms a small set of covers, uses those images once and leaves earlier cards in place", () => {
    const {
      grid,
      observers: [warm, load],
      covers,
      onCount,
    } = browse();
    const first = grid.firstElementChild;
    const boundary = grid.lastElementChild;
    warm.enter();
    expect(covers.length).toBeGreaterThan(0);
    expect(covers.length).toBeLessThan(grid.childElementCount);
    expect(covers[0].getAttribute("src")).toBe("/cover/24.webp");
    expect(covers[0].srcset).toBe("/tiny/24.webp 1x");
    expect(grid.childElementCount).toBe(24);
    load.enter();
    expect(grid.firstElementChild).toBe(first);
    expect(grid.children[24].firstElementChild).toBe(covers[0]);
    load.enter(boundary);
    expect(grid.childElementCount).toBe(48);
    load.enter();
    expect(grid.childElementCount).toBe(51);
    expect(onCount.mock.calls.flat()).toEqual([24, 48, 51]);
    expect(load.target).toBeNull();
  });
  it("discards queued work from previous filters and skips a failed prefetch", () => {
    const {
      grid,
      observers: [warm, load],
      covers,
      onCoverError,
      stop,
    } = browse();
    warm.enter();
    Object.defineProperty(covers[0], "complete", { value: true });
    load.enter();
    expect(onCoverError).toHaveBeenCalledOnce();
    expect(grid.children[24].children.length).toBe(0);
    const boundary = grid.lastElementChild;
    stop();
    load.enter(boundary);
    warm.enter(boundary);
    expect(grid.childElementCount).toBe(48);
    expect(covers.length).toBe(6);
  });
  it("continues to load in data saver mode without fetching ahead", () => {
    const { observers, covers, grid } = browse({ saveData: true });
    expect(observers).toHaveLength(1);
    observers[0].enter();
    expect(grid.childElementCount).toBe(48);
    expect(covers).toHaveLength(0);
  });
  it("keeps every result reachable when observers are unavailable", () => {
    expect(browse({ observe: false }).grid.childElementCount).toBe(51);
  });
});
