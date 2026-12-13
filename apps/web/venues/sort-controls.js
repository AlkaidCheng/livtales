import { priceMeals } from "./sorting.js";

const labels = {
  fit: "Best match",
  any: "Meal per guest",
  lunch: "Lunch per guest",
  dinner: "Dinner per guest",
  anyTable: "Meal per table",
  lunchTable: "Lunch per table",
  dinnerTable: "Dinner per table",
  estimate: "Estimated total",
  ceremony: "Ceremony fee",
  size: "Smallest room",
  capacity: "Largest room",
  walk: "MTR walk",
  offers: "Offers",
  photos: "Photos",
  name: "Venue name",
  expiry: "Menu expiry",
};

export function sortLabel(key, guests) {
  return key === "size" && guests ? "Closest fit" : labels[key];
}

// Changing a meal filter takes priority over the previous price ordering.
export function compatibleSort(key, meal, guests) {
  if (key === "estimate" && !guests) return "fit";
  if (!priceMeals[key] || meal === "any") return key;
  if (meal === "ceremony") return "ceremony";
  return key.endsWith("Table") ? meal + "Table" : meal;
}

const directionLabels = {
  name: ["A to Z", "Z to A"],
  expiry: ["Earliest first", "Latest first"],
  size: ["Smallest first", "Largest first"],
  capacity: ["Smallest first", "Largest first"],
  walk: ["Shortest first", "Longest first"],
  offers: ["Fewest first", "Most first"],
  photos: ["Fewest first", "Most first"],
};
const directions = (key) =>
  directionLabels[key] ?? ["Lowest first", "Highest first"];
const defaultOrder = (key) =>
  ["capacity", "offers", "photos", "expiry"].includes(key) ? "desc" : "asc";

export function sortButton(settings, t, icon) {
  const { sort, direction, guests } = settings;
  const title = t(sortLabel(sort, guests));
  const automatic = sort === "fit";
  const dir = automatic
    ? ""
    : t(directions(sort)[direction === "desc" ? 1 : 0]);
  const reverse = automatic
    ? ""
    : `<button type="button" data-click="reverse" title="${t("Reverse order")}" aria-label="${t("Reverse order")} · ${dir}">${icon(direction)}</button>`;
  return `<div class="sort-buttons"><button type="button" data-click="sort" data-compact="${t("Sort by")}" aria-haspopup="dialog" aria-label="${t("Sort by")} · ${title}${dir ? " · " + dir : ""}">${automatic ? icon("sort") : ""}<span>${title}</span>${dir ? '<span class="direction-label">' + dir + "</span>" : ""}${icon("down")}</button>${reverse}</div>`;
}

export function sortHint(key, guests) {
  if (key === "ceremony")
    return "Starting fee per ceremony, including known service charges. Extra guests may cost more.";
  if (key.endsWith("Table"))
    return "Starting price for one table with known service charges. Table sizes and minimums vary.";
  if (priceMeals[key])
    return "Starting menu price with known service charges. Table rates use published seats at a full table, before minimums and extras.";
  switch (key) {
    case "fit":
      return "Prioritises menu dates, room fit, prices, photos and access.";
    case "estimate":
      return "Starting total for the suggested menu, including minimums and known service charges.";
    case "walk":
      return "Walk times are available for a few venues only.";
    case "size":
      return guests
        ? "Smallest room that seats your group. Check each menu’s booking minimum."
        : "Smallest published room capacity. Add guests to find the closest fit.";
    case "capacity":
      return "Seats in the largest room with published capacity.";
    case "photos":
      return "Number of photos in the venue gallery.";
    case "offers":
      return "Number of published offer listings. Check dates and conditions.";
    case "expiry":
      return "Latest end date among matching menus, including reference menus.";
    case "name":
      return "Names follow the selected language.";
  }
}

export function openSort(sheet, modal, settings, t, icon, coverage) {
  const { sort, meal, guests } = settings;
  const option = (key, label = sortLabel(key, guests)) =>
    `<label><input type="radio" name="sort" value="${key}" aria-label="${t(sortLabel(key, guests))}" ${key === sort ? "checked" : ""}><span>${t(label)}</span></label>`;
  const group = (heading, choices) =>
    `<fieldset><legend>${t(heading)}</legend><div class="sort-options">${choices}</div></fieldset>`;
  const mealOptions = (suffix) =>
    Object.entries({ any: "Any meal", lunch: "Lunch", dinner: "Dinner" })
      .filter(([key]) => meal === "any" || key === meal)
      .map(([key, label]) => option(key + suffix, label))
      .join("");
  const pricing =
    meal === "ceremony"
      ? ""
      : meal === "any"
        ? group("Price per guest", mealOptions("")) +
          group("Price per table", mealOptions("Table"))
        : group("Menu price", option(meal) + option(meal + "Table"));
  modal(
    "Sort venues",
    `<form id="sort-form"><div class="sort-fields">
    <div class="sort-options">${option("fit")}${option("expiry")}${option("name")}</div>
    ${pricing}
    ${group("Package price", option("estimate") + (meal === "any" || meal === "ceremony" ? option("ceremony") : ""))}
    ${group("Rooms & travel", option("size") + option("capacity") + option("walk"))}
    ${group("Venue details", option("offers") + option("photos"))}
    </div><div class="sort-footer">
      <div id="order-choice"></div>
      <small id="sort-hint" aria-live="polite"></small>
      <div class="dialog-end"><button type="button" data-reset>${t("Reset sort")}</button><button type="submit" class="primary">${t("Apply sort")}${icon("next")}</button></div>
    </div></form>`,
  );
  const form = sheet.querySelector("#sort-form");
  const update = () => {
    const key = form.elements.sort.value;
    const active = key === sort ? settings.direction : defaultOrder(key);
    const input =
      key === "estimate" && !guests
        ? `<label class="sort-guests">${t("Guests")}<input type="number" min="1" max="99999" inputmode="numeric" name="count" required placeholder="${t("Guest count")}"></label>`
        : "";
    const buttons = directions(key)
      .map((label, i) => {
        const value = i ? "desc" : "asc";
        return `<label><input type="radio" name="direction" value="${value}" ${value === active ? "checked" : ""}><span>${icon(value)} ${t(label)}</span></label>`;
      })
      .join("");
    form.querySelector("#order-choice").innerHTML =
      key === "fit"
        ? ""
        : input +
          `<div class="sort-options direction" role="group" aria-label="${t("Order")}">${buttons}</div>`;
    const count =
      key === "fit" || (key === "estimate" && !guests) ? "" : coverage(key);
    form.querySelector("#sort-hint").innerHTML =
      count + t(sortHint(key, guests));
  };
  form.addEventListener("change", (e) => {
    if (e.target.name === "sort") update();
  });
  form.querySelector("[data-reset]").onclick = () => {
    form.elements.sort.value = "fit";
    update();
    form.requestSubmit();
  };
  update();
}
