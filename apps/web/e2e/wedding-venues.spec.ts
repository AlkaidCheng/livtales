import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "./fixtures";
import { addMember } from "./helpers/membership";
import { openCollection } from "./helpers/quiet-chrome";

async function openGuide(page: Page, email: string) {
  // The CI journey must never depend on gallery hosts.
  await page.route("https://**/*", (route) => {
    const url = new URL(route.request().url());
    if (
      url.hostname !== "www.dorsetthotels.com" ||
      url.pathname.includes("ballroom-2")
    )
      return route.abort();
    return route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#eee8fa"/></svg>',
    });
  });
  await page.goto("/sign-in/development");
  await page.getByLabel("Name", { exact: true }).fill("Planner");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/events$/u);
  await openCollection(page, "Wedding venues");
  await expect(
    page.getByRole("heading", { name: "Wedding venues" }),
  ).toBeVisible();
}

test("sorts published lunch prices before a headcount and restores the list after opening a venue @webkit-desktop @webkit-mobile", async ({
  page,
}) => {
  await openGuide(page, `wedding-sort-${randomUUID()}@example.test`);
  const listing = page.locator(".venue-card");
  const headings = listing.getByRole("heading");
  const sort = page.getByRole("button", { name: /^Sort by/u });
  await sort.click();
  const picker = page.getByRole("dialog", { name: "Sort venues" });
  await picker.getByRole("radio", { name: "Lunch per guest" }).check();
  await expect(picker).toContainText("Comparable venues");
  await picker.getByRole("button", { name: "Apply sort" }).click();
  const price = listing.first().locator(".amount b");
  await expect(price).toContainText("per guest");
  const startingPrice = async () =>
    Number(((await price.textContent()) ?? "").replace(/[^0-9.]/gu, ""));
  const lowest = await startingPrice();
  await page.getByRole("button", { name: /Reverse order/u }).click();
  await expect.poll(startingPrice).toBeGreaterThan(lowest);
  await expect(page.getByRole("spinbutton", { name: "Guests" })).toHaveValue(
    "",
  );
  await sort.click();
  await picker.getByRole("button", { name: "Reset sort" }).click();
  await expect(sort).toHaveAccessibleName(/Best match/u);
  const firstBatch = await headings.allTextContents();
  await listing.last().scrollIntoViewIfNeeded();
  const nextVenue = headings.nth(firstBatch.length).getByRole("link");
  await expect(nextVenue).toBeVisible();
  expect(
    (await headings.allTextContents()).slice(0, firstBatch.length),
  ).toEqual(firstBatch);
  await nextVenue.click();
  await page.getByRole("link", { name: "Back to results" }).click();
  await expect(nextVenue).toBeInViewport();
});

test("opens the guide from an empty space and shares a shortlist without an event @webkit-desktop @webkit-mobile", async ({
  page,
  request,
  isMobile,
}) => {
  const email = `wedding-${randomUUID()}@example.test`;
  const createAccount = async (email: string) => {
    const identity = await request.post("/api/auth/development/sign-in", {
      data: { email, displayName: "Planner" },
    });
    expect(identity.status()).toBe(200);
    return identity.json();
  };
  const owner = await createAccount(email);
  const otherEmail = `partner-${randomUUID()}@example.test`;
  const partner = await createAccount(otherEmail);
  await addMember(request, owner, { ...partner, email: otherEmail }, "editor");
  await openGuide(page, email);
  const space = new URL(page.url()).searchParams.get("space");
  expect(space).toBe(owner.workspace.id);
  expect(new URL(page.url()).pathname).toBe("/venues");
  for (const label of ["Guests", "Budget", "Year"]) {
    await expect(
      page.getByRole("spinbutton", { name: new RegExp(label, "u") }),
    ).toHaveValue("");
  }
  const listing = page.locator(".venue-card");
  await expect(listing).toHaveCount(24);
  const palette = page.locator(".palette");
  await palette.locator("summary").click();
  await palette.getByRole("button", { name: "Blush pink" }).click();
  await palette.getByLabel("Venue sources only").check();
  await expect(listing.first()).toBeVisible();
  await expect(listing.first().locator(".card-palette")).toContainText(
    /Venue example|Published palette choices|Room interior/u,
  );
  await palette.getByRole("button", { name: "All colours" }).click();
  await palette.locator("summary").click();
  await page.getByRole("searchbox").fill("Dorsett Tsuen Wan");
  await expect(listing).toHaveCount(1);
  await expect(listing).toContainText("per table");
  const guests = page.getByRole("spinbutton", { name: "Guests" });
  await guests.fill("132");
  await guests.blur();
  await expect(listing).toContainText("Before extras");
  await guests.clear();
  await guests.blur();
  await expect(listing).toContainText("per table");
  await page.getByRole("button", { name: "Save ·", exact: false }).click();
  await expect(
    page.getByRole("button", { name: /Remove bookmark/ }),
  ).toBeVisible();
  const read = await request.get("/api/workspaces/current/venue-bookmarks", {
    headers: {
      authorization: `Bearer ${partner.accessToken}`,
      "x-workspace-id": space ?? "",
    },
  });
  expect(read.status()).toBe(200);
  expect(await read.json()).toEqual({ ids: ["dorsett"] });
  await page.reload();
  await page.locator("nav").getByRole("link", { name: /Saved/ }).click();
  await page
    .getByRole("heading", { name: /Dorsett Tsuen Wan/ })
    .getByRole("link")
    .click();
  await expect(page.locator(".pin")).toHaveCount(1);
  const profiles = page.getByRole("group", { name: "Official pages" });
  await expect(
    profiles.getByRole("link", { name: /Instagram/ }),
  ).toHaveAttribute(
    "href",
    /^https:\/\/www\.instagram\.com\/dorsetttsuenwan\/?$/u,
  );
  await expect(profiles.getByRole("link", { name: /Facebook/ })).toBeVisible();
  const album = page.locator(".showcase");
  await expect(album.getByRole("link", { name: /Photo source/ })).toContainText(
    "dorsetthotels.com",
  );
  await expect(album.locator(".credit-name")).toContainText("Grand Ballroom");
  await album.getByRole("button", { name: "Next photo" }).click();
  await expect(album.locator(".counter")).toHaveText(/^2 \/ /u);
  await album.locator(".slide").nth(1).click();
  const viewer = page.getByRole("dialog", { name: "Gallery" });
  await expect(viewer.locator(".counter")).toHaveText(/^2 \/ /u);
  await expect(viewer.locator(".credit-name")).toHaveText(
    (await album.locator(".credit-name").textContent()) ?? "",
  );
  await viewer.getByRole("button", { name: "Previous photo" }).click();
  await expect(viewer.locator(".counter")).toHaveText(/^1 \/ /u);
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toBeHidden();
  await page
    .locator(".rate")
    .first()
    .getByRole("button", { name: "Compare" })
    .click();
  await page
    .locator("nav")
    .getByRole("link", { name: /Compare/ })
    .click();
  await expect(page.getByRole("table")).toContainText("Dorsett Tsuen Wan");
  await page.locator("nav").getByRole("link", { name: "Map" }).click();
  await page.locator(".pin.group").first().click();
  await expect(page.locator(".members")).toBeVisible();
  const options = page.getByRole("button", { name: "Map options" });
  if (isMobile) await options.click();
  await page.getByRole("button", { name: "Numbered" }).click();
  await expect(page.locator(".pin.number")).toHaveCount(8);
  if (isMobile) await options.click();
  await page.getByLabel("Language").selectOption("zh-Hant");
  await expect(
    page.getByRole("heading", { name: "地圖", exact: true }),
  ).toBeVisible();
  if (isMobile) await page.getByRole("button", { name: "地圖選項" }).click();
  await page.getByRole("link", { name: "LivTales", exact: true }).click();
  await expect(page).toHaveURL(/\/events$/u);
});

test("keeps a filtered venue across map layouts, gallery and the return from its details @webkit-desktop @webkit-mobile", async ({
  page,
  isMobile,
}) => {
  await openGuide(page, `venue-map-${randomUUID()}@example.test`);
  await page.locator("nav").getByRole("link", { name: "Map" }).click();
  const options = page.getByRole("button", { name: "Map options" });
  if (isMobile) await options.click();
  const modes = page.getByRole("group", { name: "Map view" });
  const view = (name: string) =>
    modes.getByRole("button", { name, exact: true });
  await expect(view("Explore")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Show MTR lines" }).click();
  const search = page.getByRole("searchbox");
  await search.fill("Rosewood");
  if (isMobile) await options.click();
  await view("Photos").click();
  await expect(page.locator(".pin.photos")).toHaveCount(1);
  await expect(page.locator(".map-cards article")).toHaveCount(1);
  await expect(search).toHaveValue("Rosewood");
  if (isMobile) await options.click();
  await view("Prices").click();
  await expect(page.locator(".pin.prices")).toContainText("19,880");
  await expect(page.locator(".map-cards")).not.toContainText("17,980");
  await page.locator(".pin.prices").click();
  const preview = page.getByRole("dialog", { name: /Rosewood Hong Kong/ });
  await expect(preview).toBeVisible();
  await preview.getByRole("button", { name: /Save ·/ }).click();
  await expect(
    preview.getByRole("button", { name: /Remove bookmark/ }),
  ).toBeVisible();
  await expect(
    preview.getByRole("button", { name: "Show on map" }),
  ).toBeVisible();
  await preview.getByRole("button", { name: "Compare" }).click();
  await expect(
    preview.getByRole("button", { name: "In comparison" }),
  ).toHaveAttribute("aria-pressed", "true");
  await preview.getByRole("link", { name: "View details" }).click();
  await expect(page.locator(".single-map .pin")).toHaveCount(1);
  await page.getByRole("link", { name: "Back to map" }).click();
  if (isMobile) await options.click();
  await expect(view("Prices")).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Show MTR lines" }),
  ).toHaveAttribute("aria-pressed", "true");
  if (isMobile) await page.getByRole("button", { name: "Close" }).click();
  await expect(search).toHaveValue("Rosewood");
  await expect(page.locator(".map-cards .bookmark")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  if (isMobile) {
    await page.getByRole("button", { name: "Jump to area" }).click();
    await page.getByRole("button", { name: "All venues" }).click();
  } else {
    await page.getByRole("button", { name: /^All \d+/ }).click();
  }
  await expect(page.locator(".map-cards article")).toHaveCount(158);
  const sort = page.getByRole("button", { name: /^Sort by/ });
  await sort.click();
  await page.getByRole("button", { name: "Reset sort" }).click();
  await expect(sort).toHaveAccessibleName(/Best match/);
  if (isMobile) await options.click();
  await view("Explore").click();
  await page.getByRole("button", { name: "Jump to area" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Tsim Sha Tsui \d+$/ })
    .click();
  await expect(page.locator(".members article").first()).toBeVisible();
  await page.locator(".members [data-locate]").first().click();
  await expect(page.locator(".pin")).toHaveCount(1);
  await page.getByRole("button", { name: "Previous map view" }).click();
  await expect(page.locator(".members article").nth(1)).toBeVisible();
});

test("expands the phone list without changing the visible venues and returns to the map @webkit-mobile", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "Phone layout");
  await openGuide(page, `venue-sheet-${randomUUID()}@example.test`);
  await page.locator("nav").getByRole("link", { name: "Map" }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const map = page.getByRole("region", { name: "Map", exact: true });
  const cards = page.locator(".map-cards article");
  await expect(cards.nth(1)).toBeInViewport({ ratio: 0.95 });
  const venues = await cards.locator(".map-name").allTextContents();
  await button("Show full list").click();
  await expect(map).toBeHidden();
  await expect(cards.nth(3)).toBeInViewport();
  await expect(cards.locator(".map-name")).toHaveText(venues);
  await button("Show map and list").click();
  await expect(map).toBeVisible();
  await button("Show full map").click();
  await expect(cards.first()).toBeHidden();
  await page.locator(".pin.group").first().click();
  await expect(cards.first()).toBeInViewport();
  await page.getByRole("link", { name: "Hong Kong wedding venues" }).click();
  await expect(
    page.getByRole("heading", { name: "Wedding venues" }),
  ).toBeVisible();
});
