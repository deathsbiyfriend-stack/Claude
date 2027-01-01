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
  /** How many canon characters somebody has to try out for with a writing sample. Whoever has this many accepted can skip it. */
  canonTryouts: 2,
  /** Original characters each player can have without an OC token. */
  originalFree: 1,
  /** How many characters each player can have on the wanted list, and for how long. */
  wantedMax: 3,
  wantedDays: 60,
  /** What "make unbeatable" sets every attribute to. A brand new character has 99 points in all. */
  unbeatable: 999,

  /** A rank-up always adds at least this many points, or somebody one point short of the next rank would pay for one point. */
  rankUpLeast: 25,

  maxActive: 2,
  maxPassive: 2,
  maxTravel: 1,
  /** The rank, counting from 1, at which a character gets room for one more attack, and one more passive. */
  extraActiveRank: 3,
  extraPassiveRank: 5,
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

  /** What a hit is multiplied by when it finds a weakness. Several at once never do more than the last of these. */
  broadWeakness: 1.25,
  specificWeakness: 1.5,
  frozenKinetic: 1.25,
  maxAmplify: 2,
  /** The share of a hit a resistance takes away. */
  minorResistance: 0.25,
  majorResistance: 0.5,
  maxWeaknesses: 2,
  /** How often an approved character may change what they are weak to. */
  weaknessSwaps: 1,
  weakenedHit: 0.75,
  poisonedRestore: 0.75,
  deafenedSpeed: 10,
  drainPerTurn: 0.1,
  fuelCost: 4,
  drainHeals: 1 / 3,
  /** What everything that heals somebody is multiplied by while they are blessed, or necrotic. */
  blessedHeal: 1.25,
  necroticHeal: 0.5,
  /** What a sacrifice takes from whoever makes it, and how much of their full HP they need to have left for it. */
  sacrificeShare: 0.25,
  sacrificeFloor: 0.1,
  /** How much of what was given up arrives. */
  sacrificeArrives: 0.8,
  /** A revive brings somebody back with this much of their full HP at least, and at most. */
  reviveLeast: 0.1,
  reviveMost: 0.5,
  /** What concentrating on it adds to healing that goes on, and the share of somebody's full HP a hit has to take to end that. */
  focusedHeal: 4 / 3,
  breaksFocus: 1 / 8,
  /** What too much healing turns into, as a shield. */
  overflowShield: 0.5,
  /** An attack that hits a whole side does this much of itself to each of them. */
  sweepHit: 0.6,
  ultimatePower: 12,
  ultimateCost: 20,
  /** A fight that is still going after this many rounds goes to whoever has more of their HP left. */
  maxRounds: 30,
  /** At most this share of the characters in play can have an immunity. One is always allowed. */
  immuneShare: 0.1,

  /**
   * Guard = Durability / guardDivisor, plus the rank HP bonus when rankHpInGuard is on.
   * { guardDivisor: 1, rankHpInGuard: true } gives the original formula, in which two characters
   * of equal rank can almost never do more than 1 damage: see lib/stats.test.ts.
   */
  guardDivisor: 3,
  rankHpInGuard: false,
} as const;

export type GuardRules = { guardDivisor: number; rankHpInGuard: boolean };
