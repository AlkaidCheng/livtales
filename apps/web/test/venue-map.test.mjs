import { describe, expect, it } from "vitest";
import { groupPoints, project, placePins } from "../venues/map-layout.js";
import { sortRows } from "../venues/sorting.js";
import { mapOrder, mapRows } from "../venues/map.js";
import { price, sessionRates } from "../venues/pricing.js";
import catalogue from "../venues/data/catalogue.json" with { type: "json" };

describe("venue map groups", () => {
  const first = { id: "first", lat: 22.28, lon: 114.16 };
  const second = { ...first, id: "second" };
  const nearby = { id: "nearby", lat: 22.285, lon: 114.165 };
  const distant = { id: "distant", lat: 22.4, lon: 114.25 };

  it("keeps distinct venues at the same address accessible through maximum zoom", () => {
    for (const scale of [0.01, 0.12, 0.86]) {
      const groups = groupPoints([first, distant, second], scale);
      expect(groups.map((group) => group.venues)).toEqual([
        [first, second],
        [distant],
      ]);
    }
    expect(groupPoints([], 1)).toEqual([]);
  });

  it("splits nearby pins on zoom and centres the overview on all three venues", () => {
    const places = [first, second, nearby];
    const overview = groupPoints(places, 0.03);
    const detail = groupPoints(places, 0.2);
    expect(overview).toHaveLength(1);
    expect(detail.map((group) => group.venues)).toEqual([
      [first, second],
      [nearby],
    ]);
    for (const axis of ["x", "y"]) {
      const [pair, single] = detail;
      expect(overview[0][axis]).toBeCloseTo(
        (pair[axis] * 2 + single[axis]) / 3,
      );
    }
  });

  it.each([0.005, 0.03, 0.13, 0.4, 0.86])(
    "keeps every catalogue venue exactly once at scale %s",
    (scale) => {
      const groups = groupPoints(catalogue, scale);
      const ids = groups.flatMap((group) =>
        group.venues.map((venue) => venue.id),
      );
      expect(ids.sort()).toEqual(catalogue.map((venue) => venue.id).sort());
      for (const group of groups) {
        expect(group.venues.length).toBeGreaterThan(0);
        expect(Number.isFinite(group.x) && Number.isFinite(group.y)).toBe(true);
      }
    },
  );
});

describe("published venue catalogue", () => {
  it("gives each map and shortlist entry a unique addressable id", () => {
    const ids = new Set();
    for (const venue of catalogue) {
      expect(venue.id, venue.en).toMatch(/^\S+$/);
      expect(ids.has(venue.id), venue.id).toBe(false);
      ids.add(venue.id);
    }
  });

  it("resolves each menu through the meal and room selectors and links it to a source", () => {
    for (const venue of catalogue) {
      const rooms = venue.rooms.map((room) => room.name);
      expect(rooms.length, venue.id).toBeGreaterThan(0);
      expect(new Set(rooms).size, venue.id).toBe(rooms.length);
      expect(venue.sources.length, venue.id).toBeGreaterThan(0);
      for (const link of [
        ...venue.sources,
        venue.photo,
        venue.photoSource,
        ...venue.rooms.map((room) => room.photo),
      ]) {
        if (link !== undefined)
          expect(new URL(link).protocol, venue.id).toBe("https:");
      }
      for (const rate of venue.rates ?? []) {
        const label = `${venue.id} · ${rate.name} · ${rate.meal}`;
        expect(Number.isInteger(rate.source), label).toBe(true);
        expect(venue.sources[rate.source], label).toBeDefined();
        const room = rate.room ?? rooms[0];
        expect(rooms, label).toContain(room);
        const meals = rate.meal === "both" ? ["lunch", "dinner"] : [rate.meal];
        for (const meal of meals) {
          expect(["lunch", "dinner", "ceremony"], label).toContain(meal);
          const detail = { includeReferences: true };
          expect(sessionRates(venue, meal, room, detail), label).toContain(
            rate,
          );
          expect(sessionRates(venue, meal, room).includes(rate), label).toBe(
            !rate.referenceOnly,
          );
          const other = rooms.find((name) => name !== room);
          if (rate.room && other)
            expect(
              sessionRates(venue, meal, other, detail),
              label,
            ).not.toContain(rate);
        }
      }
    }
  });

  it("never lowers a published subtotal for a larger party or invents a table size", () => {
    for (const venue of catalogue) {
      for (const rate of venue.rates ?? []) {
        const label = `${venue.id} · ${rate.name} · ${rate.meal}`;
        if (
          rate.referenceOnly ||
          (rate.unit === "table" && rate.seats == null)
        ) {
          expect(price(rate, 120), label).toBeNull();
          continue;
        }
        const estimates = [12, 48, 120, 121, 360, 540].map((guests) =>
          price(rate, guests),
        );
        for (const bound of ["low", "high"]) {
          const totals = estimates.map((cost) => cost[bound]);
          expect(
            totals.every((total) => Number.isFinite(total) && total > 0),
            label,
          ).toBe(true);
          expect(totals, label).toEqual([...totals].sort((a, b) => a - b));
        }
        const menus = rate.prices.map(
          (_, tier) => price(rate, 120, { tier }).low,
        );
        expect(price(rate, 120), label).toMatchObject({
          low: Math.min(...menus),
          high: Math.max(...menus),
        });
      }
    }
  });
});

describe("venue map layouts", () => {
  it("positions overlapping index pins separately, with leaders to the original point", () => {
    const venues = catalogue
      .slice(0, 8)
      .map((v) => ({ ...v, lon: 114.17, lat: 22.3 }));
    const cx = 160,
      cy = 149;
    const controls = [{ x: 285, y: 90, w: 54, h: 180 }];
    const { pins } = placePins(venues, {
      width: 320,
      height: 298,
      scale: 0.1,
      screen: () => [cx, cy],
      mode: "numbered",
      controls,
    });
    expect(pins.map((p) => p.venues[0].id)).toEqual(venues.map((v) => v.id));
    for (const [i, pin] of pins.entries()) {
      expect(pin.anchor).toEqual([cx, cy]);
      for (const other of pins.slice(0, i))
        expect(
          Math.hypot(pin.x - other.x, pin.y - other.y),
        ).toBeGreaterThanOrEqual(44);
    }
  });
  it.each(["explore", "photos", "prices"])(
    "keeps every hotel reachable on a small %s map",
    (mode) => {
      const screen = (p) => [
        178 + (p.x + 3800) * 0.004,
        168 + (p.y + 7000) * 0.004,
      ];
      const { pins } = placePins(catalogue, {
        width: 360,
        height: 320,
        scale: 0.004,
        screen,
        mode,
        controls: [{ x: 324, y: 110, w: 52, h: 198 }],
      });
      expect(pins.flatMap((p) => p.venues.map((v) => v.id)).sort()).toEqual(
        catalogue.map((v) => v.id).sort(),
      );
      expect(
        pins.every((p) => p.x > 0 && p.x < 360 && p.y > 0 && p.y < 320),
      ).toBe(true);
    },
  );
  it("projects published coordinates into the harbour drawing", () => {
    const p = project({ lat: 22.29411, lon: 114.17628 });
    expect(Math.hypot(p.x - 1206, p.y + 243)).toBeLessThan(3);
  });
  it("compares matching tables with known service, excluding per-person and expired prices", () => {
    const rate = { unit: "table", meal: "lunch", prices: [8000], service: 10 };
    const rows = [
      {
        v: catalogue[0],
        rates: [
          { ...rate, unit: "person", prices: [380] },
          { ...rate, referenceOnly: true },
        ],
      },
      {
        v: catalogue[1],
        rates: [rate, { ...rate, meal: "dinner", prices: [7500] }],
      },
      { v: catalogue[2], rates: [{ ...rate, prices: [8250], service: 0 }] },
    ];
    const settings = { meal: "lunch", sort: "fit" };
    const list = (state, choice = settings) => {
      const order = mapOrder(choice, state);
      const ranked = rows.map((r, i) => ({ ...r, rank: -i }));
      return mapRows(sortRows(ranked, order), order);
    };
    const prices = list({ mode: "prices" });
    expect(prices.map((p) => p.quote?.value)).toEqual([8250, 8800, undefined]);
    for (const mode of ["explore", "photos"])
      expect(list({ mode }).map((p) => p.v)).toEqual(rows.map((r) => r.v));
    expect(list({ mode: "prices", bestMatch: true }).map((p) => p.v)).toEqual(
      rows.map((r) => r.v),
    );
    expect(
      list(
        { mode: "prices" },
        { ...settings, sort: "lunchTable", direction: "desc" },
      ).map((p) => p.quote?.value),
    ).toEqual([8800, 8250, undefined]);
  });
});
