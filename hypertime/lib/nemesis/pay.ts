import type { TierKey } from "./file";

/**
 * What a boss fight pays, on top of what everybody earns for writing it. One ordinary reply earns 80 coins, so stopping
 * an Elite is worth about two of them, and a Boss three or four. Safe in the browser.
 */
export const PAY = {
  ELITE: { hero: 150, best: 50, nemesis: 300 },
  BOSS: { hero: 250, best: 100, nemesis: 500 },
  /** A fight that is over sooner than this pays its share of the whole. */
  fullFrom: 6,
  /** The same two players are paid for the same match-up once in this many days. */
  days: 14,
  /** When a Nemesis who has lost this share of their HP gets away, the heroes still get half. */
  fled: 0.5,
} as const;
const five = (n: number) => Math.round(n / 5) * 5;
/** How much of the full amount a fight of this length is worth. */
export const lengthShare = (rounds: number) => Math.min(1, rounds / PAY.fullFrom);

export type Payee = { id: string; moves: number; score: number };
/**
 * Splits what the heroes get: half by how many moves they made, and half by what those did, so that everybody who was
 * there gets something, and whoever carried it gets more. The first of the list is the one who did the most.
 */
export function heroPay(tier: TierKey, rounds: number, heroes: Payee[], part = 1): { id: string; coins: number; best: boolean }[] {
  const there = heroes.filter((h) => h.moves > 0).sort((a, b) => b.score - a.score || b.moves - a.moves);
  if (there.length === 0) return [];
  const pool = PAY[tier].hero * there.length * lengthShare(rounds) * part;
  const [moves, score] = [there.reduce((n, h) => n + h.moves, 0), there.reduce((n, h) => n + h.score, 0)];
  return there.map((h, i) => ({ id: h.id, best: i === 0, coins: five(pool * (0.5 * (h.moves / moves) + 0.5 * (score > 0 ? h.score / score : 1 / there.length)) + (i === 0 && part === 1 ? PAY[tier].best * lengthShare(rounds) : 0)) }));
}
export const nemesisPay = (tier: TierKey, rounds: number) => five(PAY[tier].nemesis * lengthShare(rounds));
