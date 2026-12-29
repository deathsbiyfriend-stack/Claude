import { describe, expect, it } from "vitest";
import { npcSchema } from "../schemas";
import { attributeCeiling, calculateTotal } from "../stats";
import { daysToRestore, npcCountCap, npcRange, npcStatCap, npcStatFloor, rangeWords } from "./limits";

describe("how strong an NPC can be", () => {
  it.each([
    [80, 40, 40],
    [99, 49, 49],
    [100, 50, 50],
    [200, 100, 50],
    [300, 150, 50],
    [400, 150, 50],
    [5994, 150, 50],
  ])("follows from a character with %i points: at most %i, at least %i", (total, cap, floor) => {
    expect(npcStatCap(total)).toBe(cap);
    expect(npcStatFloor(cap)).toBe(floor);
  });
  it("says when there is only one number that fits", () => {
    expect(rangeWords(npcRange(80))).toBe("exactly 40");
    expect(rangeWords(npcRange(200))).toBe("between 50 and 100");
  });
  it("never asks for a sheet that cannot be made", () => {
    // Six attributes of at least five. Half of 30 would be 15, which nobody can reach.
    for (let total = 30; total <= 700; total++) {
      const { floor, cap } = npcRange(total);
      expect(cap).toBeGreaterThanOrEqual(30);
      expect(floor).toBeLessThanOrEqual(cap);
      expect(attributeCeiling(cap) * 6).toBeGreaterThanOrEqual(cap);
    }
  });
});

it("gives boosters more room, and never more than the most", () => {
  expect([0, 1, 2, 3].map(npcCountCap)).toEqual([5, 8, 10, 15]);
  expect(npcCountCap(99)).toBe(15);
});

it("counts the days somebody can still be brought back", () => {
  const now = new Date("2027-01-31T12:00:00Z");
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  expect([0, 0.5, 1, 2, 29, 29.9, 30, 31, 400].map((d) => daysToRestore(ago(d), now))).toEqual([30, 30, 29, 28, 1, 1, 0, 0, 0]);
});

it("reads the same sheet as for anybody else, and is neither canon nor original", () => {
  const sheet = {
    name: "Alfred", backstory: "He has been with the family for longer than anybody can remember, and he sees everything.", portraitUrl: null, abilities: [], cosmetics: [],
    stats: { strength: 8, speed: 8, intelligence: 9, durability: 8, energy: 8, combat: 8 }, weaknesses: [{ kind: "broad", type: "heat", why: "He is an old man in a wool suit." }],
  };
  const read = npcSchema.parse(sheet);
  expect(read).toMatchObject({ kind: "ORIGINAL", forForum: false });
  expect(calculateTotal(read.stats)).toBe(49);
  expect(npcSchema.parse({ ...sheet, kind: "CANON" }).kind).toBe("ORIGINAL");
  expect(npcSchema.safeParse({ ...sheet, name: "A" }).success).toBe(false);
  expect(npcSchema.safeParse("Alfred").success).toBe(false);
});
