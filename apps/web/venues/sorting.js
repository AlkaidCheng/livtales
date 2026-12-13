import {
  bestRate,
  coversYear,
  price,
  sessionRates,
  within,
} from "./pricing.js";

// Compare starting menus at a full table, or base fees for ceremonies.
// Booking minima, extra guests and drinks belong to the party estimate.
export const priceMeals = {
  any: "any",
  lunch: "lunch",
  dinner: "dinner",
  anyTable: "any",
  lunchTable: "lunch",
  dinnerTable: "dinner",
  ceremony: "ceremony",
};

// Apply rate filters to the session being compared. A guest limit is a
// hard cap, whereas a minimum can be covered by paying for more seats.
export function listingRates(v, s) {
  const meal = priceMeals[s.sort] ?? s.meal;
  const rates = sessionRates(v, meal)
    .filter((r) => !s.guests || !r.maxGuests || s.guests <= r.maxGuests)
    .filter((r) => !s.estimate || price(r, s.guests)?.low <= s.budget)
    .filter((r) => !s.hasYear || coversYear(r, s.year))
    .filter(
      (r) =>
        !s.style ||
        `${r.name} ${r.includes ?? ""}`.toLowerCase().includes(s.style),
    )
    .filter(
      (rate) =>
        !s.affordable ||
        within(bestRate({ ...v, rates: [rate] }, s, meal), s.budget),
    );
  return { rates, first: bestRate({ ...v, rates }, s, meal) };
}

function baseline(row, key) {
  const meal = priceMeals[key];
  const byTable = key.endsWith("Table");
  let best = null;
  for (const rate of sessionRates(row, meal)) {
    if (
      meal === "ceremony"
        ? rate.unit !== "event"
        : rate.unit !== "table" && rate.unit !== "person"
    )
      continue;
    if (byTable && rate.unit !== "table") continue;
    const seats = rate.unit === "table" && !byTable ? rate.seats : 1;
    if (!Number.isSafeInteger(seats) || seats < 1) continue;
    const starting = Math.min(...(rate.prices ?? []));
    if (!Number.isFinite(starting) || starting <= 0) continue;
    const value =
      Math.round((starting * (100 + (rate.service ?? 0))) / seats) / 100;
    const partial = rate.service == null || !!rate.from;
    if (
      !best ||
      value < best.value ||
      (value === best.value && best.partial && !partial)
    )
      best = {
        value,
        rate,
        partial,
        minimum: !!(rate.minGuests || rate.minTables || rate.minSpend),
      };
  }
  return best;
}

const numeric = (value) => (Number.isFinite(value) ? { value } : null);
const english = (v) => v.en;

// The row carries the filtered rates and the same bestRate shown on its card.
export function sortMetric(row, key, name = english) {
  const { v, first } = row;
  if (priceMeals[key]) return baseline(row, key);
  switch (key) {
    case "expiry": {
      const date = row.rates
        .map((rate) => rate.until)
        .filter(Boolean)
        .sort()
        .at(-1);
      return date ? { value: date } : null;
    }
    case "estimate":
      return first?.cost
        ? {
            value: first.cost.low,
            rate: first.rate,
            partial: first.cost.partial,
            minimum: first.cost.minimum,
          }
        : null;
    case "size":
      return numeric(row.size);
    case "capacity":
      return numeric(
        Math.max(...v.rooms.map((room) => room.max).filter(Number.isFinite)),
      );
    case "walk":
      return numeric(v.walk);
    case "photos":
      return numeric(row.photos);
    case "offers":
      return numeric(v.offers?.length ?? 0);
    case "name":
      return { value: name(v) };
    default:
      return null;
  }
}

export function sortRows(rows, settings, name = english, locale = "en-HK") {
  const { sort = "fit", direction, guests } = settings;
  const sign = direction === "desc" ? -1 : 1;
  const collator = new Intl.Collator(locale);
  const result = rows.map((row) => {
    const metric = sortMetric(row, sort, name);
    // Cards and saved comparisons should quote the same menu as the sort.
    const rate = metric?.rate;
    const first =
      rate && rate !== row.first?.rate
        ? bestRate({ ...row.v, rates: [rate] }, settings, rate.meal)
        : row.first;
    return { ...row, metric, first };
  });
  return result.sort((a, b) => {
    if (sort === "fit")
      return (
        b.rank - a.rank ||
        (guests
          ? a.size - b.size
          : (b.first?.rate.until ?? "").localeCompare(
              a.first?.rate.until ?? "",
            )) ||
        a.v.en.localeCompare(b.v.en) ||
        a.v.id.localeCompare(b.v.id)
      );
    if (!!a.metric !== !!b.metric) return a.metric ? -1 : 1;
    if (a.metric && b.metric) {
      const difference =
        sort === "name" || sort === "expiry"
          ? collator.compare(a.metric.value, b.metric.value)
          : a.metric.value - b.metric.value;
      if (difference) return sign * difference;
    }
    return (
      collator.compare(name(a.v), name(b.v)) || a.v.id.localeCompare(b.v.id)
    );
  });
}
