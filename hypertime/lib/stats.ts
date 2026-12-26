import { ATTRIBUTES, ATTRIBUTE_KEYS, type AttributeKey, type StatBlock } from "./attributes";
import { RULES, type GuardRules } from "./rules";

export type Rank = {
  rankName: string;
  minTotal: number;
  maxTotal: number | null;
  hpBonus: number;
  attackBonus: number;
  order: number;
};

export type AbilitySpec = {
  id: string;
  name: string;
  type: "ACTIVE" | "PASSIVE" | "TRAVEL";
  attribute: AttributeKey;
  cost: number;
  cooldown: number;
};

export const DEFAULT_RANKS: Rank[] = [
  { rankName: "Epic", minTotal: 0, maxTotal: 99, hpBonus: 80, attackBonus: 8, order: 1 },
  { rankName: "Legendary", minTotal: 100, maxTotal: 199, hpBonus: 90, attackBonus: 9, order: 2 },
  { rankName: "Mythological", minTotal: 200, maxTotal: 299, hpBonus: 100, attackBonus: 10, order: 3 },
  { rankName: "Veteran", minTotal: 300, maxTotal: 399, hpBonus: 120, attackBonus: 12, order: 4 },
  { rankName: "Champion", minTotal: 400, maxTotal: 499, hpBonus: 130, attackBonus: 13, order: 5 },
  { rankName: "Divine", minTotal: 500, maxTotal: 599, hpBonus: 140, attackBonus: 14, order: 6 },
  { rankName: "Titanic", minTotal: 600, maxTotal: null, hpBonus: 200, attackBonus: 20, order: 7 },
];

export function calculateTotal(stats: StatBlock): number {
  return ATTRIBUTE_KEYS.reduce((sum, key) => sum + stats[key], 0);
}

export function getRank(total: number, thresholds: Rank[]): Rank {
  const sorted = [...thresholds].sort((a, b) => a.minTotal - b.minTotal);
  if (sorted.length === 0) throw new Error("No rank thresholds are set up. Run `npm run db:seed`.");
  let current = sorted[0];
  for (const rank of sorted) if (total >= rank.minTotal) current = rank;
  return current;
}

export function getNextRank(total: number, thresholds: Rank[]): Rank | null {
  const current = getRank(total, thresholds);
  return [...thresholds].sort((a, b) => a.minTotal - b.minTotal).find((r) => r.minTotal > current.minTotal) ?? null;
}

/** Highest value one attribute may have when a character is submitted. */
export function attributeCeiling(pointCap: number): number {
  return Math.floor(pointCap * RULES.attributeMaxShare);
}

/**
 * What fills a bar completely when several characters are shown together. One character far above the
 * rest, such as one an admin made unbeatable, fills theirs instead of flattening everyone else's.
 */
export function sharedScale(sheets: (StatBlock | null)[]): number {
  const best = sheets.flatMap((s) => (s ? [Math.max(...ATTRIBUTE_KEYS.map((k) => s[k]))] : [])).sort((a, b) => a - b);
  const middle = best[Math.floor((best.length - 1) / 2)] ?? 0;
  return Math.max(40, Math.min(best.at(-1) ?? 0, middle * 2.5));
}

/** Passives do not raise HP. They already thicken guard, and counting them twice made tanks unbeatable. */
export function maxHp(stats: StatBlock, rank: Rank): number {
  return stats.durability * RULES.hpPerDurability + rank.hpBonus;
}

export function maxEnergy(stats: StatBlock, abilities: AbilitySpec[] = []): number {
  return effective(stats, "energy", abilities);
}

export function passiveBonus(attribute: AttributeKey, abilities: AbilitySpec[]): number {
  return abilities.filter((a) => a.type === "PASSIVE" && a.attribute === attribute).length * RULES.passiveBonus;
}

export function effective(stats: StatBlock, attribute: AttributeKey, abilities: AbilitySpec[] = []): number {
  return stats[attribute] + passiveBonus(attribute, abilities);
}

export function abilityPower(ability: Pick<AbilitySpec, "cost" | "cooldown">): number {
  return ability.cost + ability.cooldown * RULES.powerPerCooldown;
}

export type AttackLog = {
  attribute: AttributeKey;
  attributeLabel: string;
  attributeValue: number;
  attackBonus: number;
  power: number;
  /** Half the attacker's Speed lead, or 0 when they are not faster. */
  speedEdge: number;
  attack: number;
  durability: number;
  /** Guard removed by the attacker's Intelligence. Never more than the guard itself. */
  opening: number;
  guard: number;
  defending: boolean;
  damage: number;
};

export type AttackSide = { stats: StatBlock; rank: Rank; abilities: AbilitySpec[]; defending?: boolean };

/**
 * Damage = max(1, (attribute + rank attack bonus + ability power + speed edge) - (guard - opening))
 * There are no dice. The same two sheets always give the same number, so players can check it.
 */
export function resolveAttack(
  attacker: AttackSide,
  defender: AttackSide,
  ability?: AbilitySpec,
  guardRules: GuardRules = RULES,
): { damage: number; log: AttackLog } {
  const strike: AttributeKey =
    effective(attacker.stats, "combat", attacker.abilities) > effective(attacker.stats, "strength", attacker.abilities) ? "combat" : "strength";
  const attribute = ability ? ability.attribute : strike;
  const attributeValue = effective(attacker.stats, attribute, attacker.abilities);
  const power = ability ? abilityPower(ability) : 0;
  const lead = effective(attacker.stats, "speed", attacker.abilities) - effective(defender.stats, "speed", defender.abilities);
  const speedEdge = Math.max(0, Math.floor(lead / RULES.speedEdgeDivisor));
  const attack = attributeValue + attacker.rank.attackBonus + power + speedEdge;

  const durability = effective(defender.stats, "durability", defender.abilities);
  const baseGuard = Math.floor(durability / guardRules.guardDivisor) + (guardRules.rankHpInGuard ? defender.rank.hpBonus : 0);
  const guard = defender.defending ? baseGuard * RULES.defendMultiplier : baseGuard;
  const opening = Math.min(guard, Math.floor(effective(attacker.stats, "intelligence", attacker.abilities) / RULES.openingDivisor));
  const damage = Math.max(1, attack - (guard - opening));

  return {
    damage,
    log: {
      attribute,
      attributeLabel: ATTRIBUTES[attribute].label,
      attributeValue,
      attackBonus: attacker.rank.attackBonus,
      power,
      speedEdge,
      attack,
      durability,
      opening,
      guard,
      defending: Boolean(defender.defending),
      damage,
    },
  };
}

/**
 * Raises a build to `target` total points, handing out the difference in proportion to what is
 * already there so a speedster stays a speedster. Largest remainders get the leftover points.
 */
export function raiseToTotal(stats: StatBlock, target: number): StatBlock {
  const total = calculateTotal(stats);
  const gain = target - total;
  if (gain <= 0) return { ...stats };
  const shares = ATTRIBUTE_KEYS.map((key) => {
    const exact = total > 0 ? (stats[key] / total) * gain : gain / ATTRIBUTE_KEYS.length;
    return { key, whole: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = gain - shares.reduce((s, x) => s + x.whole, 0);
  for (const share of [...shares].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    share.whole += 1;
    left -= 1;
  }
  const next = { ...stats };
  for (const share of shares) next[share.key] += share.whole;
  return next;
}
