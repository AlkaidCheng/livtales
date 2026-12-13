import { randomUUID } from "node:crypto";
import { expect, test } from "./fixtures";
import { addMember } from "./helpers/membership";

test("shares a wedding shortlist through the event and explores the offline map @webkit-desktop @webkit-mobile", async ({
  page,
  request,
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
  const created = await request.post("/api/events", {
    headers: { authorization: `Bearer ${owner.accessToken}` },
    data: { displayName: "Our wedding", timezone: "Asia/Hong_Kong" },
  });
  expect(created.status()).toBe(201);
  const event = await created.json();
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
  await page.getByRole("link", { name: /Our wedding/ }).click();
  await expect(page).toHaveURL(
    new RegExp(`/events/${event.id}\\?view=overview$`, "u"),
  );
  await expect(
    page.getByRole("tab", { name: "Overview", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page
    .getByRole("button", { name: "Actions for Our wedding", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Hong Kong wedding venues" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Wedding venues" }),
  ).toBeVisible();
  const space = new URL(page.url()).searchParams.get("space");
  expect(space).toBeTruthy();
  for (const label of ["Guests", "Budget", "Year"]) {
    await expect(
      page.getByRole("spinbutton", { name: new RegExp(label, "u") }),
    ).toHaveValue("");
  }
  const listing = page.locator(".venue-card");
  await expect(listing).toHaveCount(24);
  const headings = listing.getByRole("heading");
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

  const palette = page.locator(".palette");
  await palette.locator("summary").click();
  await palette.getByRole("button", { name: "Blush pink" }).click();
  await palette.getByLabel("Venue-listed themes only").check();
  await expect(listing.first()).toBeVisible();
  await expect(listing.first().locator(".card-palette")).toContainText(
    "Venue-listed décor",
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
  const read = await request.get(`/api/events/${event.id}`, {
    headers: {
      authorization: `Bearer ${partner.accessToken}`,
      "x-workspace-id": space ?? "",
    },
  });
  expect(read.status()).toBe(200);
  expect((await read.json()).customProperties.hkWeddingVenueIds).toEqual([
    "dorsett",
  ]);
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
  await page.getByRole("button", { name: "Numbered" }).click();
  await expect(page.locator(".pin.number")).toHaveCount(8);
  await page.getByLabel("Language").selectOption("zh-Hant");
  await expect(
    page.getByRole("heading", { name: "地圖", exact: true }),
  ).toBeVisible();
});
