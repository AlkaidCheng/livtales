import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bestRate,
  coversYear,
  price,
  roomFit,
  sessionRates,
  within,
} from "../venues/pricing.js";

describe("wedding banquet estimates", () => {
  const lunch = {
    meal: "lunch",
    unit: "table",
    seats: 12,
    prices: [6888, 8888],
    drinks: [580, 880, 1080],
    service: 10,
    until: "2035-03-31",
  };

  it.each([undefined, null, "", 0, -1, 1.5, NaN])(
    "leaves costs and capacity unknown without a positive integer guest count (%s)",
    (guests) => {
      const room = { name: "Main hall", max: 360 };
      const rate = { ...lunch, minGuests: 30 };
      expect(price(rate, guests)).toBeNull();
      expect(roomFit(room, guests, rate, null)).toBeUndefined();
      const result = bestRate(
        { rooms: [room], rates: [rate] },
        { guests, meal: "any" },
      );
      expect(result.cost).toBeNull();
      expect(result.fit).toBeUndefined();
      expect(result.current).toBe(false);
    },
  );

  it("shows the newest documented menu without guessing a total or wedding year", () => {
    const newer = {
      ...lunch,
      start: "2036-04-01",
      until: "2036-12-31",
      prices: [9200],
    };
    const venue = {
      rooms: [{ name: "Library", max: 36 }],
      rates: [{ ...lunch, until: undefined }, lunch, newer],
    };
    const result = bestRate(venue, {
      meal: "lunch",
      guests: null,
      year: "",
      budget: null,
    });
    expect(result).toMatchObject({
      rate: newer,
      cost: null,
      fit: undefined,
      current: false,
    });
    expect(bestRate(venue, { meal: "lunch", year: 2035 }).rate).toBe(lunch);
  });

  it("does not claim a budget match without both a year and a positive budget", () => {
    const venue = { rooms: [{ name: "Main hall", max: 360 }], rates: [lunch] };
    const settings = { meal: "lunch", guests: 240, year: 2035 };
    const result = bestRate(venue, settings);
    expect(result.cost.count).toBe(20);
    expect(within(result, 225000)).toBe(true);
    for (const missing of [null, undefined, "", 0, -1, Infinity]) {
      expect(within(result, missing)).toBe(false);
      expect(coversYear(lunch, missing)).toBe(false);
    }
    expect(within(bestRate(venue, { ...settings, year: null }), 225000)).toBe(
      false,
    );
  });

  it("charges the chosen drinks per whole table before service", () => {
    expect(price(lunch, 84, { drink: 1 })).toMatchObject({
      count: 7,
      low: 59813.6,
      high: 75213.6,
    });
    expect(price(lunch, 85, { tier: 1, drink: 1 })).toMatchObject({
      count: 8,
      low: 85958.4,
      high: 85958.4,
    });
  });

  it("credits food and drinks toward the minimum and charges service once", () => {
    const menu = { ...lunch, minSpend: 60000 };
    expect(price(menu, 84, { drink: 1 })).toMatchObject({
      low: 66000,
      high: 75213.6,
    });
  });

  it("adds a per-guest supplement only above the ceremony allowance", () => {
    const ceremony = {
      unit: "event",
      prices: [95000],
      baseGuests: 120,
      extra: 1000,
      service: 10,
    };
    expect(price(ceremony, 100).low).toBe(104500);
    expect(price(ceremony, 125).low).toBe(110000);
  });

  it("keeps missing prices, unknown service and starting prices out of definite budget matches", () => {
    const room = { name: "Garden", max: 96 };
    function match(fields) {
      return bestRate(
        { rooms: [room], rates: [{ ...lunch, room: room.name, ...fields }] },
        { year: 2035, guests: 84, meal: "lunch" },
      );
    }
    expect(match({ seats: undefined }).cost).toBeNull();
    expect(match({ prices: [] }).cost).toBeNull();
    expect(within(match({ service: undefined }), 125000)).toBe(false);
    expect(within(match({ from: true }), 125000)).toBe(false);
    const net = match({ service: 0 });
    expect(within(net, 62215)).toBe(false);
    expect(within(net, 62216)).toBe(true);
  });

  it("charges the minimum while flagging a party below the booking threshold", () => {
    const room = { max: 120 };
    const banquet = { ...lunch, minTables: 8 };
    const buffet = { unit: "person", prices: [500], minGuests: 60, service: 0 };
    expect(price(banquet, 84)).toMatchObject({ count: 8, low: 60614.4 });
    expect(roomFit(room, 84, banquet, price(banquet, 84))).toBe(false);
    expect(price(buffet, 50).low).toBe(30000);
    expect(roomFit(room, 50, buffet, price(buffet, 50))).toBe(false);
    expect(roomFit(room, 60, buffet, price(buffet, 60))).toBe(true);
  });

  it("checks seated capacity, table limits and package limits independently", () => {
    const cost = price(lunch, 84);
    expect(roomFit({ max: 83, tables: 8 }, 84, lunch, cost)).toBe(false);
    expect(roomFit({ max: 96, tables: 6 }, 84, lunch, cost)).toBe(false);
    expect(roomFit({ max: 84, tables: 7 }, 84, lunch, cost)).toBe(true);
    expect(roomFit({}, 84, lunch, cost)).toBeUndefined();
    expect(roomFit({ max: null, tables: 7 }, 84, lunch, cost)).toBe(true);
    const capped = { ...lunch, maxGuests: 83 };
    expect(roomFit({ max: 96 }, 84, capped, price(capped, 84))).toBe(false);
  });

  it("applies a table minimum to a per-person menu only with known seating", () => {
    const menu = {
      unit: "person",
      prices: [500],
      service: 10,
      minTables: 11,
      seats: 12,
    };
    expect(price(menu, 131)).toMatchObject({
      count: 132,
      low: 72600,
      minimum: true,
      partial: false,
    });
    expect(price(menu, 133)).toMatchObject({
      count: 133,
      low: 73150,
      minimum: false,
    });
    const unknown = price({ ...menu, seats: undefined }, 131);
    expect(unknown).toMatchObject({ count: 131, partial: true });
    expect(within({ cost: unknown, fit: true, current: true }, 125000)).toBe(
      false,
    );
  });

  it("checks every eligible room before claiming a budget match", () => {
    const settings = { year: 2035, guests: 84, meal: "lunch" };
    const small = { name: "Library", max: 60 };
    const large = { name: "Garden", tables: 7 };
    const unknown = { name: "Terrace" };
    function choice(rooms, rate = lunch) {
      return bestRate({ rooms, rates: [rate] }, settings);
    }

    expect(within(choice([small, large]), 125000)).toBe(true);
    expect(choice([small, { tables: 6 }]).fit).toBe(false);
    expect(choice([small, unknown]).fit).toBeUndefined();
    expect(within(choice([small, unknown]), 125000)).toBe(false);
    expect(within(choice([]), 125000)).toBe(false);
    expect(
      within(choice([small, large], { ...lunch, room: "Library" }), 125000),
    ).toBe(false);
    expect(within(choice([large], { ...lunch, room: "Terrace" }), 125000)).toBe(
      false,
    );
  });

  it("prefers a complete meal within budget over a cheaper headline price", () => {
    const menu = { meal: "lunch", unit: "person", until: "2035-12-31" };
    const net = { ...menu, prices: [1050], service: 0 };
    const venue = {
      rooms: [{ name: "Garden", max: 180 }, { name: "Terrace" }],
      rates: [
        { ...menu, prices: [500] },
        { ...menu, prices: [600], service: 0, from: true },
        { ...menu, prices: [700], service: 0, room: "Terrace" },
        { ...menu, prices: [1000], service: 10 },
        net,
      ],
    };
    const settings = { year: 2035, guests: 165, meal: "lunch", budget: 175000 };
    expect(bestRate(venue, settings).rate).toEqual(net);
    venue.rates.push({ ...menu, prices: [800, 1600], service: 0 });
    expect(bestRate(venue, settings).rate).toEqual(net);
  });

  it("matches either boundary year without projecting beyond published dates", () => {
    const window = { start: "2034-10-01", until: "2035-03-31" };
    expect(
      [2033, 2034, 2035, 2036].map((year) => coversYear(window, year)),
    ).toEqual([false, true, true, false]);
    expect(coversYear({}, 2035)).toBe(false);
  });

  it("prefers an applicable room and year over a lower price for a different booking", () => {
    const eligible = { ...lunch, meal: "both", room: "Garden" };
    const ceremony = { meal: "ceremony", unit: "event", prices: [12000] };
    const venue = {
      rooms: [
        { name: "Garden", max: 96 },
        { name: "Study", max: 40 },
      ],
      rates: [
        { ...lunch, prices: [3000], room: "Study" },
        { ...lunch, prices: [5000], until: "2034-12-31" },
        ceremony,
        eligible,
      ],
    };
    expect(sessionRates(venue, "dinner", "Garden")).toEqual([eligible]);
    expect(sessionRates(venue, "ceremony", "Garden")).toEqual([ceremony]);
    const settings = { year: 2035, guests: 84, meal: "any" };
    expect(bestRate(venue, settings).rate).toEqual(eligible);
    expect(within(bestRate(venue, { ...settings, year: 2036 }), 125000)).toBe(
      false,
    );
  });
});

describe("venue shortlists", () => {
  const eventId = "019d6e7d-0000-7000-8000-000000000010";
  const workspace = "019d6e7d-0000-7000-8000-000000000002";
  const sharedPath = `/venues/${eventId}?space=${workspace}`;

  function openGuide(path, request) {
    vi.stubGlobal("location", new URL(path, "https://example.test"));
    vi.stubGlobal("fetch", request);
    // The standalone bundle reads its event and workspace once at startup.
    vi.resetModules();
    return import("../venues/bookmarks.js");
  }

  function eventResponse(version, ids, guests) {
    return Response.json({
      id: eventId,
      version,
      customProperties: { hkWeddingVenueIds: ids, plan: { guests } },
    });
  }

  beforeEach(() => {
    const values = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("persists standalone edits across reloads without contacting LivTales", async () => {
    const request = vi.fn();
    const path = "/hk-wedding-venues/index.html";
    const { saveVenue } = await openGuide(path, request);
    await saveVenue("island", true);
    await saveVenue("harbour", true);
    await saveVenue("island", false);
    const reloaded = await openGuide(path, request);
    expect(await reloaded.loadSaved()).toEqual(new Set(["harbour"]));
    expect(request).not.toHaveBeenCalled();
  });

  it("changes only the chosen venue in this space without reading any event", async () => {
    vi.stubGlobal("document", {
      body: { dataset: { venueSpace: workspace, venueRole: "editor" } },
    });
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ids: ["island"] }))
      .mockResolvedValueOnce(Response.json({ ids: ["harbour", "island"] }))
      .mockResolvedValueOnce(Response.json({ ids: ["harbour", "murray"] }));
    const guide = await openGuide("/venues", request);
    expect(await guide.loadSaved()).toEqual(new Set(["island"]));
    expect(await guide.saveVenue("harbour", true)).toEqual(
      new Set(["harbour", "island"]),
    );
    expect(await guide.saveVenue("island", false)).toEqual(
      new Set(["harbour", "murray"]),
    );
    const base = "/api/workspaces/current/venue-bookmarks";
    expect(
      request.mock.calls.map(([url, options]) => [
        url,
        options.method,
        options.headers["x-workspace-id"],
        options.body,
      ]),
    ).toEqual([
      [base, "GET", workspace, undefined],
      [base + "/harbour", "PUT", workspace, undefined],
      [base + "/island", "DELETE", workspace, undefined],
    ]);
  });

  it.each(["guest", "viewer"])(
    "prevents %s writes without falling back to device bookmarks",
    async (venueRole) => {
      vi.stubGlobal("document", {
        body: { dataset: { venueSpace: workspace, venueRole } },
      });
      const request = vi
        .fn()
        .mockResolvedValue(Response.json({ ids: ["island"] }));
      const guide = await openGuide("/venues", request);
      await expect(guide.saveVenue("island", true)).rejects.toThrow(
        "forbidden",
      );
      expect(request).not.toHaveBeenCalled();
      expect(await guide.loadSaved()).toEqual(
        new Set(venueRole === "viewer" ? ["island"] : []),
      );
      expect(request).toHaveBeenCalledTimes(venueRole === "viewer" ? 1 : 0);
    },
  );

  it("reapplies a removal to the latest shared event after a conflicting edit", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(eventResponse(4, ["island", "arca"], 120))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(eventResponse(5, ["island", "murray"], 144))
      .mockResolvedValueOnce(eventResponse(6, ["murray"], 144));
    const { saveVenue } = await openGuide(sharedPath, request);
    expect(await saveVenue("island", false)).toEqual(new Set(["murray"]));

    const writes = [];
    for (const [url, options] of request.mock.calls) {
      expect(url).toBe(`/api/events/${eventId}`);
      expect(new Headers(options.headers).get("x-workspace-id")).toBe(
        workspace,
      );
      if (options.method === "PATCH") writes.push(JSON.parse(options.body));
    }
    expect(writes).toEqual([
      {
        expectedVersion: 4,
        customProperties: {
          hkWeddingVenueIds: ["arca"],
          plan: { guests: 120 },
        },
      },
      {
        expectedVersion: 5,
        customProperties: {
          hkWeddingVenueIds: ["murray"],
          plan: { guests: 144 },
        },
      },
    ]);
  });

  it("accepts a concurrent save of the same venue without another write", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(eventResponse(4, [], 120))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(eventResponse(5, ["island"], 120));
    const { saveVenue } = await openGuide(sharedPath, request);
    expect(await saveVenue("island", true)).toEqual(new Set(["island"]));
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("leaves the local shortlist untouched when the shared event is read-only", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(eventResponse(4, [], 120))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    const local = await openGuide("/venues/", request);
    await local.saveVenue("arca", true);
    const shared = await openGuide(sharedPath, request);
    await expect(shared.saveVenue("island", true)).rejects.toThrow("forbidden");
    expect(await local.loadSaved()).toEqual(new Set(["arca"]));
    expect(request).toHaveBeenCalledTimes(2);
  });
});
