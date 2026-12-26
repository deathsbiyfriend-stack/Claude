import { describe, expect, it } from "vitest";
import type { StatBlock } from "./attributes";
import { IllegalMove, takeTurn, whoGoesFirst, type Fighter } from "./combat-engine";
import { DEFAULT_RANKS, maxEnergy, maxHp, type AbilitySpec } from "./stats";

const beam: AbilitySpec = { id: "beam", name: "Beam", type: "ACTIVE", attribute: "energy", cost: 12, cooldown: 2, damageType: null, extra: null, origin: "innate", sources: [] };
const flight: AbilitySpec = { id: "fly", name: "Flight", type: "TRAVEL", attribute: "speed", cost: 0, cooldown: 0, damageType: null, extra: null, origin: "innate", sources: [] };

function fighter(id: string, over: Partial<StatBlock> = {}, abilities: AbilitySpec[] = [beam, flight]): Fighter {
  const stats: StatBlock = { strength: 20, speed: 10, intelligence: 10, durability: 15, energy: 30, combat: 10, ...over };
  const rank = DEFAULT_RANKS[0];
  const hp = maxHp(stats, rank);
  const energy = maxEnergy(stats, abilities);
  return { characterId: id, name: id, stats, rank, abilities, hp, maxHp: hp, energy, maxEnergy: energy, defending: false, cooldowns: {}, weaknesses: [], resistances: [], immunity: null, statuses: [] };
}

describe("turn order", () => {
  it("goes to the faster fighter, and ties go to whoever was challenged", () => {
    expect(whoGoesFirst(fighter("a", { speed: 20 }), fighter("b")).characterId).toBe("a");
    expect(whoGoesFirst(fighter("a"), fighter("b")).characterId).toBe("b");
  });
});

describe("takeTurn", () => {
  it("does not modify the fighters it is given", () => {
    const [a, b] = [fighter("a"), fighter("b")];
    const before = structuredClone([a, b]);
    takeTurn("e", 1, a, b, { type: "ability", abilityId: "beam" });
    expect([a, b]).toEqual(before);
  });

  it("spends energy and holds the ability for exactly its cooldown", () => {
    let a = fighter("a");
    let b = fighter("b");
    const act = (action: Parameters<typeof takeTurn>[4]) => {
      const r = takeTurn("e", 1, a, b, action);
      a = r.actor;
      b = r.target;
      return r.log;
    };
    expect(act({ type: "ability", abilityId: "beam" }).energySpent).toBe(12);
    expect(a.energy).toBe(18);
    expect(() => act({ type: "ability", abilityId: "beam" })).toThrow(/Ready in 2 turns/);
    act({ type: "strike" });
    expect(() => act({ type: "ability", abilityId: "beam" })).toThrow(/Ready in 1 turn\./);
    act({ type: "strike" });
    expect(act({ type: "ability", abilityId: "beam" }).damage).toBeGreaterThan(1);
  });

  it("refuses moves the character cannot make", () => {
    const tired = { ...fighter("a"), energy: 5 };
    expect(() => takeTurn("e", 1, tired, fighter("b"), { type: "ability", abilityId: "beam" })).toThrow(IllegalMove);
    expect(() => takeTurn("e", 1, fighter("a"), fighter("b"), { type: "ability", abilityId: "fly" })).toThrow(IllegalMove);
    expect(() => takeTurn("e", 1, fighter("a"), fighter("b"), { type: "item", name: "Health pack", heal: 50 })).toThrow(/full HP/);
  });

  it("keeps guard up until the defender acts again", () => {
    const { actor: guarded } = takeTurn("e", 1, { ...fighter("a"), energy: 10 }, fighter("b"), { type: "defend" });
    expect(guarded.defending).toBe(true);
    expect(guarded.energy).toBe(18); // 10 + a quarter of 30, rounded up
    const hit = takeTurn("e", 1, fighter("b"), guarded, { type: "strike" });
    expect(hit.log.attack?.defending).toBe(true);
    expect(takeTurn("e", 2, hit.target, hit.actor, { type: "strike" }).actor.defending).toBe(false);
  });

  it("caps healing at maximum HP", () => {
    const hurt = { ...fighter("a"), hp: 200 };
    const { actor, log } = takeTurn("e", 1, hurt, fighter("b"), { type: "item", name: "Health pack", heal: 80 });
    expect(actor.hp).toBe(actor.maxHp);
    expect(log.healed).toBe(actor.maxHp - 200);
  });

  it("ends the fight at 0 HP or on a yield", () => {
    const ko = takeTurn("e", 1, fighter("a"), { ...fighter("b"), hp: 3 }, { type: "strike" });
    expect(ko.log).toMatchObject({ winnerId: "a", target: { hp: 0, hpBefore: 3 } });
    expect(takeTurn("e", 1, fighter("a"), fighter("b"), { type: "yield" }).log.winnerId).toBe("b");
  });
});
