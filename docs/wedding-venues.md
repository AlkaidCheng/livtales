# Hong Kong wedding venues

Open a wedding event in the web app, open the **Actions** menu beside the event name and choose **Hong Kong wedding venues**. The shortcut appears when the title contains “wedding”, “weddings”, “婚” or “嫁娶”. The guide opens in the same tab. The LivTales back arrow returns to the event.

The guide opens with published unit prices. Enter a guest count to see estimated totals. A budget and year are optional. English, Traditional Chinese and Simplified Chinese share the same room and package records. Search accepts all three languages. Some rooms retain the name the venue uses on its floor plan.

## Planning and sharing

- Browse the gallery or compact list. **Filters** can restrict results to documented room sizes, meal styles, menus with dates reaching the selected year and published offers. A historical menu can be useful for an initial estimate. Its expiry date still applies.
- Open the photo count on a listing for a larger gallery. On a venue page, swipe the photo strip, use its arrows or press the left and right keys. Select a photo for the full frame, thumbnail strip and source link. Selecting a room brings its identified photos to the front. Unavailable images drop out as the gallery loads.
- Open a venue and choose a room to narrow down the menus. A property-wide package needs confirmation for the room you choose. With a menu tier and drinks selected, **Compare** adds that specific combination. A comparison can include up to four options, including different menus at the same venue.
- **Map** opens a schematic drawing with all filtered properties. Drag or use the arrow keys to pan. Pinch, scroll or use the zoom controls to change scale. Click a count to open the group. **Numbered** shows eight matches at a time with the key below. On a venue page the map only shows that property. The map uses no external libraries or network requests. Check the original address before travelling.
- LivTales stores bookmarks in the event's `customProperties.hkWeddingVenueIds`. They are visible to everyone who can read the event, including people with access limited to particular parts of it. Editors can save or remove a venue. Each change is a versioned event edit and can affect undo history. Returning focus to the tab reloads the shared selection.
- Planning inputs last for the current visit. **Copy link** shares only the selected venues, rooms and menu options. The recipient can enter their own guest count and budget. The hosted link still requires event access. A link to a local file works only where that file exists at the same path.

## Prices and sources

Each entry links to its venue pages, brochures or directory listings. Room layouts, photos, access details, offers and prices are a dated research snapshot. Confirm the event date, room, private-use terms, minimum spend and final price directly. An advertised offer can have both a booking deadline and a separate event window.

Estimates round the required table count up, enforce published billing minimums, include selected drinks and apply known service charges. The comparison shows unpriced items and restrictions separately. If seats per table are unknown, the listing retains the unit price. An estimate with unknown service, an open-ended price or insufficient seating evidence cannot meet the strict year and budget filter. The guide makes no automatic adjustment for inflation and applies no promotional discounts. Ceremony packages are separate from meals.

## Build and maintain

Run `pnpm --filter @livtales/web venues` to generate `apps/web/venues/dist/index.html`. This single file also works in a local browser with device-only bookmarks. External photos and reference links require a connection. An illustration labelled as such appears when a remote picture is missing or blocked. Photos remain with their publishers. The guide contains no downloaded image collection.

The web build includes the file in the Next.js standalone output. The authenticated route at `/venues/<eventId>?space=<workspaceId>` checks event access using the existing API and sends a private, non-cacheable response. There are no new service credentials, API routes, tables or CloudBase collections. The Mini Program is unchanged.

Edit `apps/web/venues/data/catalogue.json` and `words.json` together. Keep additional photographs in `galleries.json` by venue ID. Each entry pairs an HTTPS image URL with a source page. Use the exact room name only for an identified room. Preserve venue IDs and append new rooms and rates whenever possible so existing comparison links keep pointing to the same array entries. Each rate's source is a zero-based index into the property's links. Enter explicit units, service, valid dates and booking thresholds only when supported by a source. Keep benefit thresholds separate from required minimums. Update the review date in the guide after checking the catalogue.

Use the web unit tests for calculations, source references, map clustering, route access and concurrent edits. The Playwright journey in `apps/web/e2e/wedding-venues.spec.ts` exercises the event menu, shared shortlist, comparison and interactive map against the local API.
