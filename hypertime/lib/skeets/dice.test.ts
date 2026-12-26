import { describe, expect, it } from "vitest";
import { BadRoll, newSeed, roll, showWorking } from "./dice";

const kept = (r: ReturnType<typeof roll>, part = 0) => r.parts[part].dice!.filter((d) => d.kept).map((d) => d.value);

describe("dice", () => {
  it("gives the same result for the same seed, and says which seed it was", () => {
    const seed = newSeed();
    expect(roll("4d6kh3+2", seed)).toEqual(roll("4d6kh3+2", seed));
    expect(roll("d20", seed).seed).toBe(seed);
  });

  it("adds dice, numbers and named attributes", () => {
    const r = roll("2d6 + 3 - strength", "a", (w) => (w === "strength" ? 10 : null));
    expect(r.total).toBe(kept(r).reduce((a, b) => a + b) + 3 - 10);
    expect(showWorking(r)).toMatch(/^2d6 \[\d, \d\] \+ 3 − 10 \(strength\)$/);
  });

  it("keeps the highest or the lowest", () => {
    for (let i = 0; i < 40; i++) {
      const high = roll("4d6kh3", `h${i}`);
      const all = high.parts[0].dice!.map((d) => d.value).sort((a, b) => b - a);
      expect(kept(high).sort((a, b) => b - a)).toEqual(all.slice(0, 3));
      const adv = roll("d20 adv", `a${i}`);
      expect(adv.total).toBe(Math.max(...adv.parts[0].dice!.map((d) => d.value)));
      const dis = roll("d20 disadvantage", `d${i}`);
      expect(dis.parts[0].dice).toHaveLength(2);
      expect(dis.total).toBe(Math.min(...dis.parts[0].dice!.map((d) => d.value)));
      expect(roll("d20 advantage", `a${i}`)).toEqual({ ...adv, parts: [{ ...adv.parts[0] }] });
    }
  });

  it("throws again on the top face when dice explode, and stops eventually", () => {
    const r = roll("5d2!", "boom");
    const dice = r.parts[0].dice!;
    dice.forEach((d, i) => d.value === 2 && i < dice.length - 1 && expect(dice.length).toBeGreaterThan(5));
    expect(roll("50d2!", "x").parts[0].dice!.length).toBeLessThanOrEqual(100);
  });

  it("is fair", () => {
    const seen = new Map<number, number>();
    for (let i = 0; i < 300; i++) for (const d of roll("100d6", `f${i}`).parts[0].dice!) seen.set(d.value, (seen.get(d.value) ?? 0) + 1);
    expect([...seen.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (const n of seen.values()) expect(Math.abs(n - 5000)).toBeLessThan(350);
  });

  it("explains what it cannot do", () => {
    for (const bad of ["", "banana", "2d", "d1", "0d6", "101d6", "d2000", "2d6kh5", "3d20adv", "1d6++2", "1+1+1+1+1+1+1+1+1+1+1", "99999999d6"]) expect(() => roll(bad, "s"), bad).toThrow(BadRoll);
  });
});
