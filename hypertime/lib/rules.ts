/**
 * Every tunable number in the stat and combat system. Rank bands are the one exception:
 * they live in the RankThreshold table and can be changed from /admin without a deploy.
 */
export const RULES = {
  attributeMin: 5,
  attributeDefault: 10,
  /** At creation no single attribute may take more than this share of the rank's point cap. */
  attributeMaxShare: 0.4,

  /** Canon characters each player starts with room for, and the most they can have after buying slots. */
  canonFree: 2,
  canonMax: 4,
  /** How many characters each player can have on the wanted list, and for how long. */
  wantedMax: 3,
  wantedDays: 60,
  /** What "make unbeatable" sets every attribute to. A brand new character has 99 points in all. */
  unbeatable: 999,

  maxActive: 2,
  maxPassive: 2,
  maxTravel: 1,
  maxCost: 40,
  maxCooldown: 5,

  hpPerDurability: 10,
  /** An ability hits for its attribute, plus its cost, plus this much per turn of cooldown. */
  powerPerCooldown: 4,
  /** A passive adds this much to its attribute while fighting. */
  passiveBonus: 5,
  /** Share of maximum energy restored by defending. */
  defendRestore: 0.25,
  /** Guard is multiplied by this until the defender's next turn. */
  defendMultiplier: 2,
  /** A faster fighter adds their Speed lead, divided by this, to every hit. */
  speedEdgeDivisor: 2,
  /** Intelligence finds openings: guard drops by the attacker's Intelligence divided by this. */
  openingDivisor: 3,

  /**
   * Guard = Durability / guardDivisor, plus the rank HP bonus when rankHpInGuard is on.
   * { guardDivisor: 1, rankHpInGuard: true } gives the original formula, in which two characters
   * of equal rank can almost never do more than 1 damage: see lib/stats.test.ts.
   */
  guardDivisor: 3,
  rankHpInGuard: false,
} as const;

export type GuardRules = { guardDivisor: number; rankHpInGuard: boolean };
