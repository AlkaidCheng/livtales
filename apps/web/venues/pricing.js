const positiveInteger = (value) => Number.isSafeInteger(value) && value > 0;

// Every total is a menu estimate. Date coverage and missing terms are independent.
export function price(rate, guests, options = {}) {
  if (rate.referenceOnly || !positiveInteger(guests)) return null;
  const {
    unit,
    prices,
    seats,
    service,
    minSpend = 0,
    minGuests = 0,
    minTables = 0,
  } = rate;
  const hasSeats = positiveInteger(seats);
  if (!prices?.length || (unit === "table" && !hasSeats)) return null;
  // A per-person menu can still require a minimum number of full tables.
  const tableMinimum = unit === "person" && minTables > 0;
  const paid = Math.max(
    guests,
    minGuests,
    tableMinimum && hasSeats ? minTables * seats : 0,
  );
  const count =
    unit === "table"
      ? Math.max(Math.ceil(paid / seats), minTables)
      : unit === "person"
        ? paid
        : 1;
  const extra =
    rate.extra && rate.baseGuests
      ? Math.max(0, paid - rate.baseGuests) * rate.extra
      : 0;
  const drink = rate.drinks?.[options.drink] ?? 0;
  const amounts = options.tier === undefined ? prices : [prices[options.tier]];
  if (amounts.some((v) => !Number.isFinite(v))) return null;
  const totals = amounts.map(
    (v) =>
      Math.round(
        Math.max((v + drink) * count + extra, minSpend) *
          (100 + (service ?? 0)),
      ) / 100,
  );
  return {
    count,
    low: Math.min(...totals),
    high: Math.max(...totals),
    partial: service == null || !!rate.from || (tableMinimum && !hasSeats),
    exceeds: guests > (rate.maxGuests ?? Infinity),
    minimum:
      guests < paid ||
      (unit === "table" && Math.ceil(guests / seats) < minTables),
  };
}

export function sessionRates(
  venue,
  meal,
  room,
  { includeReferences = false } = {},
) {
  return (venue.rates ?? []).filter(
    (r) =>
      (includeReferences || !r.referenceOnly) &&
      (meal === "any"
        ? r.meal !== "ceremony"
        : r.meal === meal || (meal !== "ceremony" && r.meal === "both")) &&
      (!room || !r.room || r.room === room),
  );
}

export function coversYear(rate, year) {
  return (
    !rate.referenceOnly &&
    positiveInteger(year) &&
    !!rate.until &&
    Number(rate.until.slice(0, 4)) >= year &&
    (!rate.start || Number(rate.start.slice(0, 4)) <= year)
  );
}

export function roomFit(room, guests, rate, cost) {
  if (!positiveInteger(guests)) return undefined;
  if (rate?.minGuests > guests || cost?.exceeds || cost?.minimum) return false;
  const hasCapacity = Number.isInteger(room?.max);
  if (hasCapacity && room.max < guests) return false;
  if (Number.isInteger(room?.tables) && positiveInteger(rate?.seats)) {
    const required =
      rate.unit === "table" && cost
        ? cost.count
        : Math.ceil(guests / rate.seats);
    return required <= room.tables;
  }
  return hasCapacity ? true : undefined;
}

function venueFit(rooms, guests, rate, cost) {
  if (!positiveInteger(guests)) return undefined;
  if (rate.room) {
    const room = rooms.find((candidate) => candidate.name === rate.room);
    return roomFit(room, guests, rate, cost);
  }
  // One suitable room is enough. Only rule out the venue when every room fails.
  let result = rooms.length ? false : undefined;
  for (const room of rooms) {
    const fit = roomFit(room, guests, rate, cost);
    if (fit) return true;
    if (fit === undefined) result = undefined;
  }
  return result;
}

export function bestRate(venue, settings, meal = settings.meal ?? "any") {
  const { year, guests, budget } = settings;
  const options = sessionRates(venue, meal).map((rate) => {
    const cost = price(rate, guests);
    const fit = venueFit(venue.rooms, guests, rate, cost);
    const current = coversYear(rate, year);
    return { rate, cost, fit, current };
  });

  if (!positiveInteger(guests)) {
    // Before a headcount is known, a table price and a per-person price are incomparable.
    return options.sort(
      (a, b) =>
        Number(b.current) - Number(a.current) ||
        Number(!a.rate.prices?.length) - Number(!b.rate.prices?.length) ||
        (b.rate.until ?? "").localeCompare(a.rate.until ?? ""),
    )[0];
  }

  return options.sort(
    (a, b) =>
      Number(within(b, budget)) - Number(within(a, budget)) ||
      Number(a.fit === false) - Number(b.fit === false) ||
      Number(b.current) - Number(a.current) ||
      Number(b.fit === true) - Number(a.fit === true) ||
      Number(!a.cost) - Number(!b.cost) ||
      Number(!!a.cost?.partial) - Number(!!b.cost?.partial) ||
      (a.cost?.low ?? Infinity) - (b.cost?.low ?? Infinity),
  )[0];
}

export function within(target, budget) {
  return !!(
    Number.isFinite(budget) &&
    budget > 0 &&
    target?.current &&
    target.fit === true &&
    target.cost &&
    !target.cost.partial &&
    target.cost.high <= budget
  );
}
