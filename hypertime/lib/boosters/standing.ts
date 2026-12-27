import { asTier, GRACE_DAYS, monthsBetween, REMIND_DAYS_LEFT, tierInfo, type Tier } from "./perks";

/** Where one player stands, and where they should. No database and no clock in here, so every case can be tested. */
const DAY = 24 * 60 * 60_000;

export type Standing = {
  tier: number;
  since: Date | null;
  endsAt: Date | null;
  reminded: boolean;
  gift: number;
  giftUntil: Date | null;
};
export type Change = "started" | "back" | "up" | "down" | "ending" | "reminder" | "ended";
type Facts = {
  now: Date;
  /** The highest tier on offer. The others are counted all the same. */
  top: number;
  /** The boosts on their Discord account, or null when they do not boost or have none connected. */
  boost: { boosts: number; since: Date } | null;
  /** When Skeets last had a good look at who boosts. */
  lookedAt: Date | null;
};

export const giftOf = (was: Pick<Standing, "gift" | "giftUntil">, now: Date): Tier => (was.gift > 0 && (!was.giftUntil || was.giftUntil > now) ? asTier(was.gift) : 0);

export function nextStanding(was: Standing, { now, top, boost, lookedAt }: Facts): { next: Standing; change: Change | null } {
  const gift = giftOf(was, now);
  const overGift = was.gift > 0 && gift === 0;
  const base = { gift, giftUntil: gift ? was.giftUntil : null };
  const tier = Math.min(asTier(Math.max(boost?.boosts ?? 0, gift)), top);

  if (tier > 0) {
    const next = { ...base, tier, since: was.since ?? boost?.since ?? now, endsAt: null, reminded: false };
    return { next, change: was.tier === 0 ? "started" : was.endsAt ? "back" : tier > was.tier ? "up" : tier < was.tier ? "down" : null };
  }
  const nothing = { ...base, tier: 0, since: null, endsAt: null, reminded: false };
  if (was.tier === 0) return { next: nothing, change: null };
  // Everybody knew the last day of a gift from the start, so it ends on it.
  if (overGift) return { next: nothing, change: "ended" };
  if (!was.endsAt) return { next: { ...was, ...base, endsAt: new Date(now.getTime() + GRACE_DAYS * DAY), reminded: false }, change: "ending" };
  if (now >= was.endsAt) {
    // Without a look since that day they may well be boosting again. A week without any look at all is long enough.
    const sure = (lookedAt !== null && lookedAt >= was.endsAt) || now.getTime() >= was.endsAt.getTime() + GRACE_DAYS * DAY;
    return sure ? { next: nothing, change: "ended" } : { next: { ...was, ...base }, change: null };
  }
  if (!was.reminded && was.endsAt.getTime() - now.getTime() <= REMIND_DAYS_LEFT * DAY) return { next: { ...was, ...base, reminded: true }, change: "reminder" };
  return { next: { ...was, ...base }, change: null };
}

/** The coins still owed for this month. Somebody who reaches a higher tier halfway gets the difference, not a second payment. */
export const stipendDue = (tier: number, paid: number) => Math.max(0, tierInfo(tier).stipend - paid);

export const monthsOf = (standing: Pick<Standing, "since">, now: Date) => (standing.since ? monthsBetween(standing.since, now) : 0);
