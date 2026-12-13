import { describe, expect, it } from "vitest";
import {
  colours,
  evidenceLabels,
  matchesPalette,
  orderPhotos,
  photoColours,
  publisher,
} from "../venues/decor.js";
import { photosFor } from "../venues/gallery.js";
import social from "../venues/data/social.json" with { type: "json" };
import catalogue from "../venues/data/catalogue.json" with { type: "json" };
import words from "../venues/data/words.json" with { type: "json" };

describe("wedding décor", () => {
  it("matches any chosen colour and can exclude unadvertised examples", () => {
    const venue = { decor: { colors: ["white"] } };
    const seen = photoColours([
      { colors: ["blue", "pink"] },
      {},
      { colors: ["blue"] },
    ]);
    expect(seen).toEqual(["blue", "pink"]);
    expect(matchesPalette(venue, seen, ["blue", "red"], false)).toBe(true);
    expect(matchesPalette(venue, seen, ["blue", "red"], true)).toBe(false);
    expect(matchesPalette(venue, seen, ["white", "red"], true)).toBe(true);
    expect(matchesPalette({}, seen, [], true)).toBe(false);
    expect(matchesPalette({}, [], [], false)).toBe(true);
    expect(matchesPalette({}, [], ["pink"], false)).toBe(false);
  });

  it("distinguishes an independent report from a venue's own display", () => {
    const source = { colors: ["lavender"], kind: "report" };
    expect(matchesPalette({ decor: source }, [], ["lavender"], false)).toBe(
      true,
    );
    expect(matchesPalette({ decor: source }, [], ["lavender"], true)).toBe(
      false,
    );
    expect(
      matchesPalette(
        { decor: { ...source, kind: "example" } },
        [],
        ["lavender"],
        true,
      ),
    ).toBe(true);
  });

  it("promotes matching colours within the chosen hall without changing other galleries", () => {
    const pink = { room: "Terrace", colors: ["pink"] };
    const neutral = { room: "Ballroom" };
    const blush = { room: "Ballroom", colors: ["pink"] };
    const order = [pink, neutral, blush];
    expect(orderPhotos(order, { name: "Ballroom" }, ["pink"])).toEqual([
      blush,
      neutral,
      pink,
    ]);
    expect(orderPhotos(order, undefined, ["pink"])).toEqual([
      pink,
      blush,
      neutral,
    ]);
    expect(order).toEqual([pink, neutral, blush]);
  });

  it("connects every décor filter to translated colours and traceable examples", () => {
    for (const venue of catalogue) {
      const photos = photosFor(venue);
      for (const item of photos) {
        if (item.room)
          expect(
            venue.rooms.some((r) => r.name === item.room),
            venue.id,
          ).toBe(true);
        if (item.colors?.length)
          expect(new URL(item.source).protocol).toBe("https:");
        if (item.date)
          expect(new Date(item.date).toISOString().slice(0, 10)).toBe(
            item.date,
          );
      }
      if (venue.decor) {
        expect(new URL(venue.decor.source).protocol).toBe("https:");
        if (venue.decor.related)
          expect(new URL(venue.decor.related).protocol).toBe("https:");
        expect(words[evidenceLabels[venue.decor.kind]], venue.id).toHaveLength(
          2,
        );
        expect(words[venue.decor.text]).toHaveLength(2);
      }
      for (const key of [
        ...photoColours(photos),
        ...(venue.decor?.colors ?? []),
      ]) {
        expect(words[colours[key]], venue.id).toHaveLength(2);
      }
    }
  });
});

describe("photo credits", () => {
  it("identifies social platforms from the credited publisher, including short links", () => {
    expect(publisher("https://m.facebook.com/photo/1")).toBe("Facebook");
    expect(publisher("https://www.instagram.com/p/example/")).toBe("Instagram");
    expect(publisher("https://xhslink.com/a/example")).toBe("REDnote");
    expect(publisher("https://www.xiaohongshu.com/explore/1")).toBe("REDnote");
    expect(publisher("https://example.org/?link=instagram.com")).toBe(
      "example.org",
    );
    expect(publisher("https://notfacebook.com")).toBe("notfacebook.com");
  });
  it("matches social links to their labelled platform and venue", () => {
    const ids = new Set(catalogue.map((v) => v.id));
    for (const [id, profiles] of Object.entries(social)) {
      expect(ids.has(id), id).toBe(true);
      for (const profile of profiles) {
        expect(new URL(profile.source).protocol).toBe("https:");
        expect(publisher(profile.source), id).toBe(profile.platform);
        if (profile.post) {
          expect(new URL(profile.via).protocol).toBe("https:");
          expect(words[profile.post]).toHaveLength(2);
        } else {
          expect(new URL(profile.source).pathname).not.toMatch(
            /^\/(p|reel|share|search_result)\//,
          );
        }
      }
    }
  });
});
