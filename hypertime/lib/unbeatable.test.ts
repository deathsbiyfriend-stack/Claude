import { describe, expect, it } from "vitest";
import { ATTRIBUTE_KEYS, type StatBlock } from "./attributes";
import { takeTurn, type Fighter } from "./combat-engine";
import { RULES } from "./rules";
import { calculateTotal, DEFAULT_RANKS, getRank, maxEnergy, maxHp, type AbilitySpec } from "./stats";

function fighter(id: string, each: number, abilities: AbilitySpec[] = []): Fighter {
  const stats = Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, each])) as StatBlock;
  const rank = getRank(calculateTotal(stats), DEFAULT_RANKS);
  const hp = maxHp(stats, rank);
  const energy = maxEnergy(stats, abilities);
  return { characterId: id, name: id, stats, rank, abilities, hp, maxHp: hp, energy, maxEnergy: energy, defending: false, cooldowns: {}, weaknesses: [], resistances: [], immunity: null, statuses: [] };
}

describe("a character an admin made unbeatable", () => {
  const smite: AbilitySpec = { id: "smite", name: "Smite", type: "ACTIVE", attribute: "energy", cost: 30, cooldown: 0, damageType: null, extra: null, origin: "innate", sources: [] };
  const titan = () => fighter("titan", Math.floor(DEFAULT_RANKS.at(-1)!.minTotal / 6) + 1, [smite]);
  const lucifer = () => fighter("lucifer", RULES.unbeatable);

  it("falls to nobody: the top rank barely scratches them", () => {
    const { log } = takeTurn("e", 1, titan(), lucifer(), { type: "ability", abilityId: "smite" });
    expect(log.damage).toBe(1);
    expect(log.target.maxHp).toBeGreaterThan(9000);
  });

  it("ends the fight in one hit, even against the top rank on guard", () => {
    const { log } = takeTurn("e", 1, lucifer(), { ...titan(), defending: true }, { type: "strike" });
    expect(log.winnerId).toBe("lucifer");
  });
});
