import { describe, expect, it } from "vitest";
import { diffSheet, type Sheet, type SheetAbility } from "./sheet-diff";

const ability = (name: string, over: Partial<SheetAbility> = {}): SheetAbility => ({ name, description: "Does a thing.", type: "ACTIVE", attribute: "speed", cost: 8, cooldown: 1, damageType: null, extra: null, origin: "innate", sources: [], ...over });
const sheet = (over: Partial<Sheet> = {}): Sheet => ({
  name: "Barry Allen",
  alias: "The Flash",
  species: null,
  backstory: "Late for everything.",
  stats: { strength: 10, speed: 30, intelligence: 15, durability: 14, energy: 20, combat: 10 },
  abilities: [ability("Lightning throw"), ability("Run", { type: "TRAVEL" })],
  weaknesses: [],
  resistance: null,
  scale: 10,
  restraint: null,
  ...over,
});

describe("diffSheet", () => {
  it("has nothing to compare on a first submission", () => {
    const d = diffSheet(null, sheet());
    expect(d.resubmitted).toBe(false);
    expect(d.text).toEqual([]);
    expect(d.stats.every((s) => s.before === s.after)).toBe(true);
    expect(d.abilities.map((a) => a.change)).toEqual(["same", "same"]);
  });

  it("reports changed stats and text", () => {
    const now = sheet({ alias: null, backstory: "On time, once.", stats: { ...sheet().stats, speed: 35, strength: 5 } });
    const d = diffSheet(sheet(), now);
    expect(d.text).toEqual([{ label: "Alias", before: "The Flash", after: "" }]);
    expect(d.backstoryChanged).toBe(true);
    expect(d.stats.filter((s) => s.before !== s.after).map((s) => [s.key, s.before, s.after])).toEqual([["strength", 10, 5], ["speed", 30, 35]]);
  });

  it("tells added, removed, changed and renamed abilities apart", () => {
    const now = sheet({ abilities: [ability("Lightning throw", { cost: 20 }), ability("Phase", { type: "PASSIVE" })] });
    const d = diffSheet(sheet(), now);
    expect(d.abilities.map((a) => [a.change, a.now?.name ?? null, a.was?.name ?? null])).toEqual([
      ["changed", "Lightning throw", "Lightning throw"],
      ["added", "Phase", null],
      ["removed", null, "Run"],
    ]);
    const renamed = diffSheet(sheet(), sheet({ abilities: [ability("Bolt"), ability("Run", { type: "TRAVEL" })] }));
    expect(renamed.abilities.map((a) => [a.change, a.now?.name, a.was?.name])).toEqual([["changed", "Bolt", "Lightning throw"], ["same", "Run", "Run"]]);
  });
});
