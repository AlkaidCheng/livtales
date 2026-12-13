import { describe, expect, it } from "vitest";
import { groupPoints } from "../venues/map.js";
import { price, sessionRates } from "../venues/pricing.js";
import catalogue from "../venues/data/catalogue.json" with { type: "json" };

describe("venue map groups", () => {
  const first = { id: "first", lat: 22.28, lon: 114.16 };
  const second = { ...first, id: "second" };
  const nearby = { id: "nearby", lat: 22.285, lon: 114.165 };
  const distant = { id: "distant", lat: 22.4, lon: 114.25 };

  it("keeps distinct venues at the same address accessible through maximum zoom", () => {
    for (const scale of [0.5, 2, 14]) {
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
    const overview = groupPoints(places, 1);
    const detail = groupPoints(places, 8);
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

  it.each([0.3, 1, 2.7, 8, 14])(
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
