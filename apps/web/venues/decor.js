// These groups describe décor in the photographs or documented by a venue.
// A visual match alone never establishes that a colour is available to book.
export const colours = {
  white: "Ivory & white",
  champagne: "Champagne & gold",
  pink: "Blush pink",
  lavender: "Lavender & purple",
  blue: "Blue tones",
  red: "Red & burgundy",
  peach: "Peach & coral",
  green: "Greenery",
  brown: "Warm wood",
  silver: "Silver & grey",
  black: "Black & charcoal",
};

export const evidenceLabels = {
  choices: "Published palette choices",
  example: "Venue example",
  interior: "Room interior",
  report: "Independent source",
};

const platforms = {
  "hotel-icon.com": "Hotel ICON",
  "thevendry.com": "The Vendry",
  "myseasons.com.hk": "My Seasons",
  "cosmopolitan.com.hk": "Cosmopolitan",
  "thebeat.asia": "The Beat",
  "worldclassweddingvenues.com": "World Class Wedding Venues",
  "runhotel.hk": "RunHotel",
  "instagram.com": "Instagram",
  "facebook.com": "Facebook",
  "fb.com": "Facebook",
  "fb.watch": "Facebook",
  "xiaohongshu.com": "REDnote",
  "xhslink.com": "REDnote",
  "rednote.com": "REDnote",
  "wevow.esdlife.com": "WeVow",
  "wedding.esdlife.com": "ESDlife",
  "openrice.com": "OpenRice",
  "mygiftdeco.com": "My Gift Deco",
  "hkwvdb.com": "HKWVDB",
  "bespoke-wedding.com": "Bespoke Wedding",
  "plantoo.com.hk": "Plantoo",
  "venuehub.hk": "VenueHub",
  "allaboutwedding.com": "All About Wedding",
  "weddinghk.hk": "WeddingHK",
  "heychoices.com": "HeyChoices",
};
export function publisher(url) {
  const host = new URL(url).hostname.replace(/^www\./, "");
  for (const [domain, label] of Object.entries(platforms)) {
    if (host === domain || host.endsWith(`.${domain}`)) return label;
  }
  return host;
}

export function photoColours(items) {
  return [...new Set(items.flatMap((item) => item.colors ?? []))];
}

export function matchesPalette(venue, observed, selected, listedOnly) {
  const documented = venue.decor?.colors ?? [];
  if (listedOnly && (!documented.length || venue.decor.kind === "report"))
    return false;
  return (
    !selected.length ||
    selected.some(
      (c) => documented.includes(c) || (!listedOnly && observed.includes(c)),
    )
  );
}

export function orderPhotos(items, room, selected = []) {
  const rank = (item) =>
    (room && item.room === room.name ? 2 : 0) +
    (selected.some((c) => item.colors?.includes(c)) ? 1 : 0);
  return items.slice().sort((a, b) => rank(b) - rank(a));
}
