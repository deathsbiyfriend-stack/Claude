import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, readSettings } from "../settings";
import { CANON_ICONS, PIN_ICON_KEYS } from "./icons";
import { ATLAS, DISPUTED, INDEPENDENT, isStale, whereLine, whoHolds } from "./rules";
import { BOARD_PLACES, placeId, seedSql } from "./seed";
import { areaOf, corners, geometrySchema, holds, middle } from "./shapes";
import { paletteOf, SKIN_KEYS } from "./skins";
import { WORLDS } from "./worlds";

const DAY = 86_400_000;
const counted = (...teams: [string, number][]) => whoHolds(new Map(teams));

describe("Who holds a place", () => {
  it("is the first team, when it is half as strong again as the second", () => {
    expect(counted(["gotham-knights", 4], ["rogues", 2])).toBe("gotham-knights");
    expect(counted(["gotham-knights", 3], ["rogues", 2])).toBe("gotham-knights");
    expect(counted(["rogues", 1])).toBe("rogues");
  });
  it("is disputed when it is close", () => {
    expect(counted(["gotham-knights", 4], ["rogues", 3])).toBe(DISPUTED);
    expect(counted(["a", 1], ["b", 1])).toBe(DISPUTED);
    expect(counted(["a", 1], ["b", 1], ["c", 1])).toBe(DISPUTED);
  });
  it("is nobody when nobody is there, and people without a team count as one of their own", () => {
    expect(counted()).toBeNull();
    expect(counted(["a", 0])).toBeNull();
    expect(counted([INDEPENDENT, 3], ["a", 1])).toBe(INDEPENDENT);
  });
});

describe("Where somebody is, in words", () => {
  const now = Date.now();
  const at = (days: number) => new Date(now - days * DAY).toISOString();
  it("goes stale after a week, unless they are at home", () => {
    expect(isStale("CURRENT", at(6.9), now)).toBe(false);
    expect(isStale("CURRENT", at(7.1), now)).toBe(true);
    expect(isStale("HOME", at(90), now)).toBe(false);
    expect(ATLAS.staleDays).toBe(7);
  });
  it("says so plainly", () => {
    const place = "The Narrows, Gotham City";
    expect(whereLine({ mode: "CURRENT", place, to: null, movedAt: at(1) }, now)).toBe("In The Narrows, Gotham City");
    expect(whereLine({ mode: "CURRENT", place, to: null, movedAt: at(9.5) }, now)).toBe("Last seen in The Narrows, Gotham City, 9 days ago");
    expect(whereLine({ mode: "CURRENT", place: "GCPD Headquarters, Midtown", address: true, to: null, movedAt: at(1) }, now)).toBe("At GCPD Headquarters, Midtown");
    expect(whereLine({ mode: "CURRENT", place: "GCPD Headquarters, Midtown", address: true, to: null, movedAt: at(8) }, now)).toBe("Last seen at GCPD Headquarters, Midtown, 8 days ago");
    expect(whereLine({ mode: "HOME", place, to: null, movedAt: at(40) }, now)).toBe("At home in The Narrows, Gotham City");
    expect(whereLine({ mode: "IN_TRANSIT", place, to: "Metropolis", movedAt: at(0) }, now)).toBe("On the way from The Narrows, Gotham City to Metropolis");
    expect(whereLine({ mode: "UNKNOWN", place: null, to: null, movedAt: at(0) }, now)).toBe("Off the grid");
  });
});

describe("The ten worlds", () => {
  it("are all there, each inside the one above it", () => {
    expect(WORLDS.map((w) => w.key)).toEqual(["earth", "gotham", "metropolis", "themyscira", "atlantis", "watchtower", "fortress", "oa", "new-genesis", "apokolips"]);
    const earth = WORLDS[0];
    expect(earth.parentKey).toBeNull();
    for (const w of WORLDS.slice(1)) {
      expect(w.parentKey, w.name).toBe("earth");
      expect(earth.regions.filter((r) => r.opens === w.key), `the door of ${w.name}`).toHaveLength(1);
    }
  });
  it("have the places the forum needs", () => {
    const earth = WORLDS[0];
    expect(earth.regions.length).toBeGreaterThanOrEqual(20);
    for (const w of WORLDS.slice(1)) expect(w.regions.length, w.name).toBeGreaterThanOrEqual(3);
    for (const slug of Object.values(BOARD_PLACES)) expect(earth.regions.map((r) => r.slug)).toContain(slug);
  });
  it("keep every place and every address on the map", () => {
    for (const w of WORLDS) {
      const slugs = w.regions.map((r) => r.slug);
      expect(new Set(slugs).size, w.name).toBe(slugs.length);
      expect(new Set(w.pins.map((p) => p.slug)).size, w.name).toBe(w.pins.length);
      for (const r of w.regions) {
        expect(geometrySchema.safeParse(r.geometry).success, `${w.name}: ${r.name}`).toBe(true);
        for (const [x, y] of corners(r.geometry)) {
          expect(x, `${w.name}: ${r.name}`).toBeGreaterThanOrEqual(0);
          expect(x, `${w.name}: ${r.name}`).toBeLessThanOrEqual(w.width);
          expect(y, `${w.name}: ${r.name}`).toBeGreaterThanOrEqual(0);
          expect(y, `${w.name}: ${r.name}`).toBeLessThanOrEqual(w.height);
        }
        expect(areaOf(corners(r.geometry)), `${w.name}: ${r.name}`).toBeGreaterThan(100);
        expect(holds(r.geometry, middle(r.geometry)), `the middle of ${r.name}`).toBe(true);
      }
      for (const p of w.pins) {
        expect(p.at[0] >= 0 && p.at[0] <= w.width && p.at[1] >= 0 && p.at[1] <= w.height, `${w.name}: ${p.name}`).toBe(true);
        expect([...PIN_ICON_KEYS, ...CANON_ICONS], p.name).toContain(p.icon);
        if (p.region) expect(slugs, p.name).toContain(p.region);
      }
    }
  });
  it("say the same as the migrations that put them up", () => {
    const sql = ["20270125100000_the_atlas", "20270126100000_atlas_more_places"].map((m) => readFileSync(`prisma/migrations/${m}/migration.sql`, "utf8")).join("\n");
    const same = (line: string) => line.replace(/(, true, 'APPROVED', CURRENT_TIMESTAMP)?\)[,;]?$/, "");
    const there = new Set(sql.split("\n").map(same));
    for (const line of seedSql().split("\n")) expect(there, line).toContain(same(line));
    expect(sql).toContain(placeId("region", "earth", "gotham-city"));
  });
  it("have six looks, each with every colour", () => {
    expect(SKIN_KEYS).toHaveLength(6);
    for (const w of WORLDS) for (const skin of SKIN_KEYS) for (const [name, value] of Object.entries(paletteOf(w.key, skin))) expect(value, `${w.name}, ${skin}, ${name}`).toBeDefined();
  });
  it("keep fifteen pictures for the addresses people add", () => expect(PIN_ICON_KEYS).toHaveLength(15));
});

describe("The look somebody chose", () => {
  it("is part of their settings, and one that is gone falls back", () => {
    expect(DEFAULT_SETTINGS.mapSkin).toBe("modern");
    expect(readSettings({ mapSkin: "noir" }).mapSkin).toBe("noir");
    expect(readSettings({ mapSkin: "crayon", plainPosts: true })).toMatchObject({ mapSkin: "modern", plainPosts: true });
  });
});
