import { describe, expect, it } from "vitest";
import {
  bestRate,
  price,
  sessionRates,
  coversYear,
} from "../venues/pricing.js";
import { listingRates, sortMetric, sortRows } from "../venues/sorting.js";

const table = {
  meal: "both",
  unit: "table",
  prices: [9200, 8100],
  seats: 12,
  service: 10,
};
const person = { meal: "lunch", unit: "person", prices: [740], service: 0 };
const ids = (rows) => rows.map((r) => r.v.id);

describe("venue sorting", () => {
  it("shows expired menus only as references and keeps them out of price comparisons", () => {
    const old = {
      ...person,
      prices: [125],
      referenceOnly: true,
      until: "2026-08-31",
    };
    const venue = { rooms: [], rates: [old, person] };
    expect(
      sessionRates(venue, "lunch", null, { includeReferences: true }),
    ).toEqual([old, person]);
    expect(price(old, 100)).toBeNull();
    expect(coversYear(old, 2026)).toBe(false);
    expect(listingRates(venue, { meal: "lunch" }).rates).toEqual([person]);
    expect(sortMetric(venue, "lunch").value).toBe(740);
  });

  it("compares starting menus at full tables and keeps minima out of unit prices", () => {
    const dinner = { ...table, minTables: 8, minSpend: 90000, drinks: [500] };
    const row = { rates: [dinner, person] };
    expect(sortMetric(row, "any")).toMatchObject({
      rate: person,
      value: 740,
      partial: false,
    });
    expect(sortMetric(row, "lunch").value).toBe(740);
    expect(sortMetric(row, "dinner")).toEqual({
      rate: dinner,
      value: 742.5,
      minimum: true,
      partial: false,
    });
    expect(
      sortMetric({ rates: [{ ...table, seats: 10 }] }, "dinner").value,
    ).toBe(891);
  });

  it("never assumes seats or mixes event prices, per-person ceremonies and filtered-out menus", () => {
    const event = {
      meal: "ceremony",
      unit: "event",
      prices: [20000],
      service: 10,
    };
    const row = {
      v: { rates: [person] },
      rates: [
        { ...table, seats: undefined },
        { ...table, seats: 0 },
        { ...table, seats: 2.5 },
        { ...event, meal: "both" },
        { ...person, meal: "ceremony" },
        event,
      ],
    };
    expect(sortMetric(row, "any")).toBeNull();
    expect(sortMetric(row, "ceremony")).toMatchObject({
      value: 22000,
      rate: event,
    });
  });

  it("keeps a table quote with no stated seats out of per-guest rankings", () => {
    const row = { rates: [person, { ...table, seats: undefined }] };
    expect(sortMetric(row, "dinner")).toBeNull();
    expect(sortMetric(row, "lunch").value).toBe(740);
    for (const key of ["anyTable", "lunchTable", "dinnerTable"])
      expect(sortMetric(row, key).value).toBe(8910);
    expect(sortMetric({ rates: [person] }, "lunchTable")).toBeNull();
  });

  it("ranks the latest published expiry for each venue and leaves undated rates last", () => {
    const rows = [[], ["2027-05-31", "2026-06-30"], ["2026-11-30"]].map(
      (dates, i) => ({
        v: { id: String(i), en: String(i) },
        rates: dates.map((until) => ({ until })),
      }),
    );
    expect(ids(sortRows(rows, { sort: "expiry", direction: "desc" }))).toEqual([
      "1",
      "2",
      "0",
    ]);
    expect(ids(sortRows(rows, { sort: "expiry" }))).toEqual(["2", "1", "0"]);
  });

  it("flags unconfirmed service and starting prices, favouring a firm rate on a tie", () => {
    const unconfirmed = { ...person, service: undefined };
    const from = { ...person, from: true };
    for (const rate of [unconfirmed, from]) {
      expect(sortMetric({ rates: [rate] }, "lunch")).toMatchObject({
        value: 740,
        partial: true,
      });
      expect(sortMetric({ rates: [rate, person] }, "lunch").rate).toBe(person);
    }
  });

  it("checks the selected ceremony against date filters and hard guest limits before ranking", () => {
    const event = {
      meal: "ceremony",
      unit: "event",
      prices: [8800],
      until: "2027-02-28",
      service: 0,
    };
    const flexible = { ...event, prices: [12888], baseGuests: 40, extra: 328 };
    const v = {
      rooms: [],
      rates: [
        { ...person, until: "2026-12-31" },
        { ...event, maxGuests: 40 },
        flexible,
      ],
    };
    const s = {
      sort: "ceremony",
      meal: "any",
      year: 2027,
      hasYear: true,
      guests: 45,
    };
    const row = listingRates(v, s);
    expect(row.rates).toEqual([flexible]);
    expect(row.first.cost.low).toBe(14528);
    expect(sortMetric(row, "ceremony").value).toBe(12888);
    expect(listingRates(v, { ...s, sort: "lunch" }).rates).toEqual([]);
  });

  it("keeps the comparison menu in sync with the selected price", () => {
    const dinner = { ...table, meal: "dinner" };
    const v = { id: "one", en: "One", rooms: [], rates: [person, dinner] };
    const row = { v, rates: v.rates, first: { rate: person } };
    const [sorted] = sortRows([row], { sort: "dinner", guests: 36 });
    expect(sorted.first.rate).toBe(dinner);
    expect(sorted.first.cost.low).toBe(26730);
    expect(row.first.rate).toBe(person);
  });

  it("reverses the same party estimate including minimum tables, keeping unpriced venues last", () => {
    const settings = { sort: "estimate", guests: 76, meal: "lunch" };
    const rows = [
      { id: "unknown", rates: [{ ...table, seats: undefined }] },
      { id: "range", rates: [{ ...person, prices: [740, 2000] }] },
      { id: "minimum", rates: [{ ...table, minTables: 8 }] },
    ].map((v) => ({
      v: { ...v, en: v.id },
      first: bestRate({ ...v, rooms: [{ max: 120 }] }, settings),
    }));
    const ascending = sortRows(rows, settings);
    expect(ids(ascending)).toEqual(["range", "minimum", "unknown"]);
    expect(ascending[1].metric).toMatchObject({ value: 71280, minimum: true });
    expect(ascending[1].first.fit).toBe(false);
    expect(ids(sortRows(rows, { ...settings, direction: "desc" }))).toEqual([
      "minimum",
      "range",
      "unknown",
    ]);
    expect(ids(rows)).toEqual(["unknown", "range", "minimum"]);
  });

  it("uses published seating only, distinguishes zero from missing data, and counts offers and photos", () => {
    const rows = [
      {
        v: { id: "a", en: "A", rooms: [{ tables: 30 }] },
        size: Infinity,
        photos: 4,
      },
      {
        v: { id: "b", en: "B", rooms: [{ max: 40 }, { max: 120 }], walk: 0 },
        size: 40,
        photos: 0,
      },
      {
        v: {
          id: "c",
          en: "C",
          rooms: [{ max: 90 }],
          walk: 3,
          offers: ["Tea", "Parking"],
        },
        size: 90,
        photos: 1,
      },
    ];
    const order = (sort, direction) => ids(sortRows(rows, { sort, direction }));
    expect(order("size")).toEqual(["b", "c", "a"]);
    expect(order("capacity")).toEqual(["c", "b", "a"]);
    expect(order("walk")).toEqual(["b", "c", "a"]);
    expect(order("walk", "desc")).toEqual(["c", "b", "a"]);
    expect(order("photos")).toEqual(["b", "c", "a"]);
    expect(order("offers", "desc")).toEqual(["c", "a", "b"]);
  });

  it("preserves automatic match ranking and uses localized names and stable ids on ties", () => {
    const rows = [
      {
        v: { id: "b", en: "Bee", zh: "乙" },
        rank: 2,
        size: 90,
        first: { rate: { until: "2028-01-01" } },
      },
      { v: { id: "a", en: "Ace", zh: "乙" }, rank: 2, size: 60 },
      { v: { id: "c", en: "Cee", zh: "一" }, rank: 1, size: 40 },
    ];
    expect(ids(sortRows(rows, { sort: "fit" }))).toEqual(["b", "a", "c"]);
    expect(ids(sortRows(rows, { sort: "fit", guests: 30 }))).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(ids(sortRows(rows, { sort: "name" }, (v) => v.zh, "zh-HK"))).toEqual(
      ["c", "a", "b"],
    );
  });
});
