import { describe, expect, it } from "vitest";
import type { StatBlock } from "./attributes";
import { RULES } from "./rules";
import { abilityLimits, abilityPower, calculateTotal, DEFAULT_RANKS, getNextRank, getRank, maxEnergy, maxHp, raiseToTotal, rankUp, resolveAttack, trainingProblem, type AbilitySpec } from "./stats";

const stats = (over: Partial<StatBlock> = {}): StatBlock => ({ strength: 10, speed: 10, intelligence: 10, durability: 10, energy: 10, combat: 10, ...over });
const epic = DEFAULT_RANKS[0];
const side = (over: Partial<StatBlock> = {}, abilities: AbilitySpec[] = [], defending = false) => ({ stats: stats(over), rank: epic, abilities, defending });
const passive = (attribute: AbilitySpec["attribute"]): AbilitySpec => ({ id: `p-${attribute}`, name: "Passive", type: "PASSIVE", attribute, cost: 0, cooldown: 0, damageType: null, extra: null, origin: "innate", sources: [] });

describe("ranks", () => {
  it("makes room for a third attack, and later a third passive", () => {
    expect(DEFAULT_RANKS.map((r) => abilityLimits(r.order)).map((l) => [l.ACTIVE, l.PASSIVE, l.TRAVEL])).toEqual([[2, 2, 1], [2, 2, 1], [3, 2, 1], [3, 2, 1], [3, 3, 1], [3, 3, 1], [3, 3, 1]]);
  });
  it("places totals on the right side of every boundary", () => {
    const at = (n: number) => getRank(n, DEFAULT_RANKS).rankName;
    expect([0, 99, 100, 199, 200, 299, 300, 399, 400, 499, 500, 599, 600, 5000].map(at)).toEqual([
      "Epic", "Epic", "Legendary", "Legendary", "Mythological", "Mythological", "Veteran", "Veteran", "Champion", "Champion", "Divine", "Divine", "Titanic", "Titanic",
    ]);
  });
  it("does not depend on the order the table comes back in", () => {
    expect(getRank(250, [...DEFAULT_RANKS].reverse()).rankName).toBe("Mythological");
  });
  it("has nothing above Titanic", () => {
    expect(getNextRank(60, DEFAULT_RANKS)?.rankName).toBe("Legendary");
    expect(getNextRank(900, DEFAULT_RANKS)).toBeNull();
  });
});

describe("derived values", () => {
  it("computes HP as Durability x 10 plus the rank bonus", () => {
    expect(maxHp(stats({ durability: 20 }), epic)).toBe(280);
  });
  it("adds energy passives to the pool", () => {
    expect(maxEnergy(stats({ energy: 30 }), [passive("energy")])).toBe(35);
  });
  it("prices ability power from cost and cooldown", () => {
    expect(abilityPower({ cost: 10, cooldown: 2 })).toBe(10 + 2 * RULES.powerPerCooldown);
  });
});

describe("resolveAttack", () => {
  it("adds up to the number it reports", () => {
    const { damage, log } = resolveAttack(side({ strength: 30, speed: 20, intelligence: 12 }), side({ durability: 24, speed: 10 }));
    expect(log).toMatchObject({ attribute: "strength", attributeValue: 30, attackBonus: 8, power: 0, speedEdge: 5, attack: 43, guard: 8, opening: 4 });
    expect(damage).toBe(43 - (8 - 4));
  });
  it("strikes with Combat when it beats Strength", () => {
    expect(resolveAttack(side({ combat: 25 }), side()).log.attribute).toBe("combat");
  });
  it("uses the ability's own attribute", () => {
    const beam: AbilitySpec = { id: "b", name: "Beam", type: "ACTIVE", attribute: "energy", cost: 10, cooldown: 0, damageType: null, extra: null, origin: "innate", sources: [] };
    const { log } = resolveAttack(side({ energy: 30 }), side(), beam);
    expect(log).toMatchObject({ attribute: "energy", attributeValue: 30, power: 10 });
  });
  it("doubles guard while defending", () => {
    const open = resolveAttack(side({ strength: 30 }), side({ durability: 30 })).log.guard;
    expect(resolveAttack(side({ strength: 30 }), side({ durability: 30 }, [], true)).log.guard).toBe(open * 2);
  });
  it("never lets openings push guard below zero", () => {
    const { log, damage } = resolveAttack(side({ intelligence: 90 }), side({ durability: 6 }));
    expect(log.opening).toBe(log.guard);
    expect(damage).toBe(log.attack);
  });
  it("always does at least 1", () => {
    expect(resolveAttack(side({ strength: 5, combat: 5, intelligence: 5 }), side({ durability: 300 }, [], true)).damage).toBe(1);
  });
  it("shows why the original formula was changed: subtracting the rank HP bonus pins damage to 1", () => {
    const original = { guardDivisor: 1, rankHpInGuard: true };
    const strongestStart = side({ strength: 39, combat: 5, speed: 39 });
    const weakestTarget = side({ durability: 5, speed: 5 });
    expect(resolveAttack(strongestStart, weakestTarget, undefined, original).damage).toBe(1);
    expect(resolveAttack(strongestStart, weakestTarget).damage).toBeGreaterThan(40);
  });
});

describe("raiseToTotal", () => {
  it("lands exactly on the target and keeps the shape of the build", () => {
    const before = stats({ speed: 39, strength: 7, durability: 13 });
    const after = raiseToTotal(before, 200);
    expect(calculateTotal(after)).toBe(200);
    expect(after.speed).toBe(Math.max(...Object.values(after)));
    for (const key of Object.keys(before) as (keyof StatBlock)[]) expect(after[key]).toBeGreaterThanOrEqual(before[key]);
  });
  it("leaves a build alone when it is already there", () => {
    expect(raiseToTotal(stats(), 60)).toEqual(stats());
  });
});

describe("rankUp", () => {
  const to = (total: number, ranks = DEFAULT_RANKS) => { const up = rankUp(total, ranks); return up && [up.next.rankName, up.target]; };
  it("goes to the next rank, one at a time, and stops at the top", () => {
    expect([100, 200, 300, 400, 500].map((t) => to(t))).toEqual([["Mythological", 200], ["Veteran", 300], ["Champion", 400], ["Divine", 500], ["Titanic", 600]]);
    expect(to(600)).toBeNull();
    expect(to(5994)).toBeNull();
  });
  it("always adds something worth having, even one point short of the next rank", () => {
    expect(to(99)).toEqual(["Legendary", 124]);
    expect(to(60)).toEqual(["Legendary", 100]);
  });
  it("brings trained points along, in whichever order they were bought", () => {
    expect(to(145)).toEqual(["Mythological", 245]);
    expect(rankUp(rankUp(120, DEFAULT_RANKS)!.target, DEFAULT_RANKS)!.target).toBe(320);
    expect(rankUp(rankUp(100, DEFAULT_RANKS)!.target + 20, DEFAULT_RANKS)!.target).toBe(320);
  });
  it("never skips a rank, even if an admin has made one of them small", () => {
    const small = DEFAULT_RANKS.map((r) => (r.order >= 4 ? { ...r, minTotal: r.minTotal - 80 } : r));
    expect(to(195, small)).toEqual(["Mythological", 219]);
  });
});

describe("trainingProblem", () => {
  it("works inside a rank and stops at its last point", () => {
    expect(trainingProblem("Wally", 124, 5, DEFAULT_RANKS)).toBeNull();
    expect(trainingProblem("Wally", 194, 5, DEFAULT_RANKS)).toBeNull();
    expect(trainingProblem("Wally", 195, 5, DEFAULT_RANKS)).toMatch(/as Legendary. Ranking up to Mythological/);
  });
  it("cannot be used instead of the first rank-up", () => expect(trainingProblem("Wally", 99, 5, DEFAULT_RANKS)).not.toBeNull());
  it("has no end at the top", () => expect(trainingProblem("Dream", 5994, 5, DEFAULT_RANKS)).toBeNull());
});
