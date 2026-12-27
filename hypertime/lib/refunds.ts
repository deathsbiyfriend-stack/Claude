import type { StatBlock } from "./attributes";
import type { DamageType } from "./powers";

/**
 * Getting coins back for something from the shop. Safe to use in the browser.
 *
 * Everything comes back within a week, a few times a month. After that it is half, so that nobody can wear the
 * whole shop for the price of one frame by swapping it every week. What has been used up cannot go back at all.
 */
export const REFUNDS = { fullDays: 7, fullTimes: 3, everyDays: 30, later: 0.5 } as const;
const DAY = 24 * 60 * 60_000;

/** What a purchase changed on a character. Without one of these there is no way back from it. */
export type Undo =
  | { kind: "stats"; before: StatBlock; after: StatBlock }
  /** A second resistance, or the first one raised from minor to major. */
  | { kind: "resistance"; type: DamageType }
  | { kind: "major" };

export const fullUntil = (bought: Date) => new Date(bought.getTime() + REFUNDS.fullDays * DAY);
export const limitSince = (now: Date) => new Date(now.getTime() - REFUNDS.everyDays * DAY);

type Paid = { cost: number; boostCoins: number };
/**
 * How many coins come back, and how many of those came with a boost. Those go back the way they came, or somebody could
 * turn a boost into a rank by buying and returning a frame. Rounding never turns one of them into an ordinary coin.
 */
export function coinsBack({ cost, boostCoins }: Paid, full: boolean) {
  const back = full ? cost : Math.floor(cost * REFUNDS.later);
  return { back, boost: cost === 0 ? 0 : Math.min(back, Math.ceil((boostCoins * back) / cost)) };
}

/** Why only a part comes back, or null when all of it does. */
export function whyLess(p: { fullUntil: Date }, fullBefore: number, used: string | null, now: Date): string | null {
  if (used) return used;
  if (now > p.fullUntil) return `It has been more than ${REFUNDS.fullDays} days, so half comes back.`;
  if (fullBefore >= REFUNDS.fullTimes) return `You had ${REFUNDS.fullTimes} full refunds in the last ${REFUNDS.everyDays} days, so half comes back.`;
  return null;
}
