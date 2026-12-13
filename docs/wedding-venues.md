# Hong Kong wedding venues

Choose **Wedding venues** under **Tools** in the LivTales sidebar. On a phone, open the menu at the top left first. The guide opens in the same tab and works in an empty space. The LivTales arrow returns to the web app.

The guide opens with published unit prices. Enter a guest count to see estimated totals. A budget and year are optional. English, Traditional Chinese and Simplified Chinese share the same room and package records. Search accepts all three languages. Some rooms retain the name the venue uses on its floor plan.

## Planning and sharing

- Browse the gallery or compact list. More results appear automatically as you scroll. The counter at the end shows how many matches are loaded. Open a venue and choose **Back to results** to return to your place. **Filters** can restrict results to documented room sizes, meal styles, menus with dates reaching the selected year and published offers. A historical menu can be useful for an initial estimate. Its expiry date still applies.
- **Colour themes** matches any chosen colour across the list, saved venues and map. By default it includes venue publications, independent reports and examples visible in the gallery. **Venue sources only** restricts matches to documented options, interiors or examples published by the venue. A display may use coloured lighting or hired décor. Confirm current choices and upgrade costs. The comparison identifies each type of evidence.
- Open the photo count on a listing for a larger gallery. On a venue page, swipe the photo strip, use its arrows or press the left and right keys. Select a photo for the full frame, thumbnail strip and source link. Selecting a room brings its identified photos to the front. Unavailable images drop out as the gallery loads. Select a colour under **Seen in photos** for a matching example. Each frame credits its publisher, with the room and publication date when known. A source date describes the article and may differ from the event date.
- The icons beside the venue type open available Facebook, Instagram and REDnote profiles. A shared group profile is labelled **Brand account**. **More photos** links to selected wedding posts with supporting articles and a separate REDnote search. Visiting these platforms may require a login. The guide loads no social widgets.
- Open a venue and choose a room to narrow down the menus. A property-wide package needs confirmation for the room you choose. With a menu tier and drinks selected, **Compare** adds that specific combination. A comparison can include up to four options, including different menus at the same venue.
- **Map** opens a schematic drawing with all filtered properties. Drag or use the arrow keys to pan. Pinch, scroll or use the zoom controls to change scale. Click a count to open the group. **Numbered** shows eight matches at a time with the key below. On a venue page the map only shows that property. The map uses no external libraries or network requests. Check the original address before travelling.
- Each LivTales space has its own shared shortlist. Members can read it. Owners and editors can add and remove venues. Changes appear when you return to the tab. Switch into a shared space before opening the guide to plan together. Someone invited only to a record can browse the guide without accessing the shortlist.
- Existing links to a specific event keep that event’s bookmarks and permissions. The sidebar never reads an event or imports its bookmarks. An old event link still edits the event when a bookmark changes.
- Planning inputs last for the current visit. **Copy link** shares only the selected venues, rooms and menu options. The recipient can enter their own guest count and budget. The hosted link still requires access to the selected space or legacy event. A link to a local file works only where that file exists at the same path.

## Prices and sources

Each entry links to its venue pages, brochures or directory listings. Room layouts, photos, access details, offers and prices are a dated research snapshot. Confirm the event date, room, private-use terms, minimum spend and final price directly. An advertised offer can have both a booking deadline and a separate event window.

Estimates round the required table count up, enforce published billing minimums, include selected drinks and apply known service charges. The comparison shows unpriced items and restrictions separately. If seats per table are unknown, the listing retains the unit price. An estimate with unknown service, an open-ended price or insufficient seating evidence cannot meet the strict year and budget filter. The guide makes no automatic adjustment for inflation and applies no promotional discounts. Ceremony packages are separate from meals.

## Build and maintain

Run `pnpm --filter @livtales/web venues` to generate `apps/web/venues/dist/index.html`. The file works in a local browser with device-only bookmarks. The catalogue, map and estimates work offline.

### Local photos

For a private build, place permitted WebP copies in `apps/web/venues/photos/`. The filename is the lowercase SHA-256 digest of the original photo URL followed by `.webp`. These copies are excluded from Git. The optional `pnpm --filter @livtales/web venues:photos` command uses Playwright Chromium to populate missing files from publicly displayable photos. Run it only for material you may store. It skips denied requests, responses marked no-store and unsupported files. The normal build makes no publisher requests.

Run the guide build after populating the cache. Keep `dist/index.html` and its sibling `dist/photos/` directory together when copying the guide. The viewer prefers local files, keeps source links and uses an explicitly labelled illustration if no image is available. The online catalogue can still load uncached photos from publishers.

For a private LivTales deployment, include `apps/web/venues/photos/` in the build context before building the web container. A clean source checkout has only links. The hosted version serves each available copy through the same access check as the page and permits browser-private caching for one day. To share copies beyond private use, confirm permissions with the publishers.

### Web integration

The web build includes the file in the Next.js standalone output. The authenticated route at `/venues?space=<workspaceId>` checks the session for the selected space and sends a private, non-cacheable response. Opening `/venues` directly uses the account’s default space. The web guide reads and edits bookmarks through `/api/workspaces/current/venue-bookmarks`. Apply migration 0084 before deploying the API and web builds. The legacy route `/venues/<eventId>?space=<workspaceId>` still checks event access. The Mini Program is unchanged.

Edit `apps/web/venues/data/catalogue.json` and `words.json` together. Keep additional photographs in `galleries.json` by venue ID. Each entry pairs an HTTPS image URL with a source page. Use the exact room name only for an identified room. Keep observed colours on each photograph (`photoColors` on covers and rooms, `colors` in the gallery). Record a source and description in `decor` with a `kind` of `choices` for a published selection, `example` for a venue’s sample setup, `interior` for a venue’s fixed finishes or `report` for a third-party account. Link directly to the brochure page where possible. Keep dining-room names and sample dates precise. Avoid deriving a palette from a menu design, lobby or unrelated room. Use `social.json` for profiles, marking shared accounts with `brand`. A post requires a label in `post` and the supporting article in `via`. Keep profiles separate from the publisher credit of each photo. Preserve venue IDs and append new rooms and rates whenever possible so existing comparison links keep pointing to the same array entries. Each rate's source is a zero-based index into the property's links. Enter explicit units, service, valid dates and booking thresholds only when supported by a source. Keep benefit thresholds separate from required minimums. Update the review date in the guide after checking the catalogue.

Use the web unit tests for calculations, source references, map clustering, route access and concurrent edits. The Playwright journey in `apps/web/e2e/wedding-venues.spec.ts` opens the guide from the sidebar of a new space and exercises the shared shortlist, comparison and interactive map against the local API.
