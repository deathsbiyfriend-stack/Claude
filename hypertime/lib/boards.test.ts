import { describe, expect, it } from "vitest";
import { bySection, inSections, moveBoard, moveSection, settle } from "./board-sections";
import { readSettings, settingsPatchSchema } from "./settings";
import { sharedScale } from "./stats";

describe("the order of the boards", () => {
  const board = (slug: string, section: string, inCharacter = true) => ({ slug, section, inCharacter });
  const boards = [board("metropolis", "Earth"), board("gotham", "Earth"), board("atlantis", "Earth"), board("oa", "Beyond"), board("lounge", "Out of character", false)];
  const names = (list: { slug: string }[]) => list.map((b) => b.slug).join(" ");

  it("goes section by section, whatever the numbers said", () => {
    const mixed = [boards[0], boards[4], boards[3], boards[1]];
    expect(bySection(mixed).map((g) => g.section)).toEqual(["Earth", "Out of character", "Beyond"]);
    expect(names(inSections(mixed))).toBe("metropolis gotham lounge oa");
  });
  it("moves a board within its section, and no further", () => {
    expect(names(moveBoard(boards, "gotham", -1))).toBe("gotham metropolis atlantis oa lounge");
    expect(names(moveBoard(boards, "gotham", 1))).toBe("metropolis atlantis gotham oa lounge");
    expect(names(moveBoard(boards, "metropolis", -1))).toBe(names(boards));
    expect(names(moveBoard(boards, "atlantis", 1))).toBe(names(boards));
    expect(names(moveBoard(boards, "nowhere", 1))).toBe(names(boards));
  });
  it("moves a section with everything in it", () => {
    expect(names(moveSection(boards, "Beyond", -1))).toBe("oa metropolis gotham atlantis lounge");
    expect(names(moveSection(boards, "Out of character", -1))).toBe("metropolis gotham atlantis lounge oa");
    expect(names(moveSection(boards, "Earth", -1))).toBe(names(boards));
  });
  it("puts a new board last in its section", () => {
    expect(names(settle(boards, board("themyscira", "Earth")))).toBe("metropolis gotham atlantis themyscira oa lounge");
    expect(names(settle(boards, board("metropolis", "Beyond")))).toBe("gotham atlantis oa metropolis lounge");
  });
  it("puts a new section above the out-of-character boards, unless it is one of those", () => {
    expect(names(settle(boards, board("lux", "Hell")))).toBe("metropolis gotham atlantis oa lux lounge");
    expect(names(settle(boards, board("art", "Workshop", false)))).toBe("metropolis gotham atlantis oa lounge art");
    expect(names(settle([], board("gotham", "Earth")))).toBe("gotham");
  });
});

describe("changing one setting", () => {
  it("leaves the others out rather than resetting them", () => {
    expect(settingsPatchSchema.parse({ colors: ["#3355ff"] })).toEqual({ colors: ["#3355ff"] });
  });
  it("takes only real colours", () => {
    expect(settingsPatchSchema.safeParse({ colors: ["red;}"] }).success).toBe(false);
  });
  it("still reads settings saved before colours existed", () => {
    expect(readSettings({ theme: "light" })).toMatchObject({ theme: "light", colors: [] });
  });
});

describe("sharedScale", () => {
  const all = (n: number) => ({ strength: n, speed: n, intelligence: n, durability: n, energy: n, combat: n });
  it("does not flatten everyone else when one character is unbeatable", () => {
    expect(sharedScale([all(50), all(60), all(70), all(999)])).toBeLessThan(200);
  });
  it("copes with an empty roster", () => {
    expect(sharedScale([])).toBe(40);
  });
});
