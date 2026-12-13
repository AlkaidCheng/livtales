import { describe, expect, it } from "vitest";
import { photoPath, photosFor, previewSet } from "../venues/gallery.js";
import catalogue from "../venues/data/catalogue.json" with { type: "json" };
import galleries from "../venues/data/galleries.json" with { type: "json" };

describe("photo selection", () => {
  it("links to local copies beside a file or through the selected event", () => {
    const link = "https://example.test/hall.jpeg";
    const files = { [link]: "test.webp" };
    const hosted = new URL("https://example.test/venues/ab12?space=cd34#map");
    expect(photoPath(link, files, new URL("file:///guide/index.html"))).toBe(
      "photos/test.webp",
    );
    expect(photoPath(link, files, hosted)).toBe("?space=cd34&photo=test.webp");
    expect(
      photoPath(
        link,
        files,
        new URL("https://example.test/venues?space=cd34#map"),
      ),
    ).toBe("?space=cd34&photo=test.webp");
    expect(photoPath(link, files, new URL("https://example.test/venues"))).toBe(
      "?photo=test.webp",
    );
    expect(photoPath(link, {}, hosted)).toBe(link);
    expect(hosted.search).toBe("?space=cd34");
  });

  it("selects local previews in the same space without rewriting publisher URLs", () => {
    const url = "https://example.test/venue.jpg";
    const files = { [url]: "abc.webp" };
    const hosted = new URL("https://example.test/venues?space=123");
    expect(previewSet(url, "card", files, hosted)).toBe(
      "?space=123&photo=abc-320.webp 1x, ?space=123&photo=abc-640.webp 2x",
    );
    expect(
      previewSet(url, "small", files, new URL("file:///guide/index.html")),
    ).toBe("photos/abc-320.webp 1x");
    expect(previewSet(url, "gallery", files, hosted)).toBe(
      "?space=123&photo=abc-640.webp 1x",
    );
    expect(previewSet(url, "card", {}, hosted)).toBe("");
  });

  it("keeps the cover once and promotes identified photos of the selected hall", () => {
    const entry = {
      id: "test-venue",
      sources: ["https://example.test/weddings"],
      photo: "https://example.test/one.jpg",
      rooms: [
        { name: "Terrace", photo: "https://example.test/one.jpg" },
        {
          name: "Garden",
          photo: "https://example.test/two.jpg",
          photoSource: "https://example.test/garden",
        },
        { name: "Banquet room" },
      ],
    };
    const all = photosFor(entry);
    expect(all.map((p) => p.room)).toEqual(["Terrace", "Garden"]);
    expect(photosFor(entry, entry.rooms[1])).toEqual([all[1], all[0]]);
    expect(all[1].source).toBe("https://example.test/garden");
    expect(photosFor(entry, entry.rooms[2])).toEqual(all);
    expect(photosFor({ ...entry, photo: undefined, rooms: [] })).toEqual([]);
  });
  it("retains each gallery photo's original source and room as the user switches rooms", () => {
    const properties = new Map(catalogue.map((v) => [v.id, v]));
    for (const [id, pictures] of Object.entries(galleries)) {
      const venue = properties.get(id);
      expect(venue, id).toBeDefined();
      const all = photosFor(venue);
      for (const item of pictures) {
        const room = venue.rooms.find((r) => r.name === item.room);
        if (item.room) expect(room, id).toBeDefined();
        const selected = photosFor(venue, room);
        if (room) expect(selected[0].room, id).toBe(room.name);
        const picture = selected.find((f) => f.url === item.url);
        expect(picture?.source, id).toBe(item.source);
        expect(new URL(item.source).protocol).toBe("https:");
        expect(new URL(item.url).protocol).toBe("https:");
        expect(selected).toHaveLength(all.length);
      }
    }
  });
});
