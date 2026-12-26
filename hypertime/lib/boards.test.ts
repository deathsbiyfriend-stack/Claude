import { describe, expect, it } from "vitest";
import { bySection } from "./board-sections";
import { readSettings, settingsPatchSchema } from "./settings";
import { sharedScale } from "./stats";

describe("bySection", () => {
  it("keeps the order, and puts a new section above the out-of-character boards", () => {
    const board = (name: string, section: string, inCharacter = true) => ({ name, section, inCharacter });
    const groups = bySection([board("Gotham", "Earth"), board("Lounge", "Out of character", false), board("Metropolis", "Earth"), board("Lux", "Hell")]);
    expect(groups.map((g) => g.section)).toEqual(["Earth", "Hell", "Out of character"]);
    expect(groups[0].boards.map((b) => b.name)).toEqual(["Gotham", "Metropolis"]);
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
