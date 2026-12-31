import { bareText } from "./bare-text";

/**
 * What a post pays: a little for the post, and more for the length. Safe to use in the browser.
 * A 1,500 character reply earns 80 and a 4,000 character solo earns 205. The shop is priced around that: see lib/pricing.ts.
 * Characters past `longest` pay nothing, so that no single post can buy a rank.
 */
export const WRITING_PAY = { post: 5, coins: 5, every: 100, longest: 10_000 } as const;
export const REWARDS = { characterApproved: 100, postApproved: WRITING_PAY.post, threadMilestone: 50, invited: 15 } as const;
/** What moderators earn for each decision: more for something nobody has read before than for something that comes back changed. */
export const REVIEW_PAY = { fresh: 20, again: 5 } as const;

/** How much somebody wrote. Formatting, link addresses and pictures do not count, and neither do rows of spaces. */
export const writtenLength = (content: string) => [...bareText(content)].length;
export const coinsForLength = (length: number) => Math.floor(Math.min(length, WRITING_PAY.longest) / WRITING_PAY.every) * WRITING_PAY.coins;
/**
 * What the length of a post is worth to its author, once it has been paid for at some length before. More writing adds
 * to that at today's rate. Less is a share of it, so a post paid at an older rate never gives back more than it brought in.
 */
export function worthNow({ paidLength, paidFor }: { paidLength: number; paidFor: number }, length: number) {
  const settled = coinsForLength(paidLength);
  if (length >= paidLength) return paidFor + coinsForLength(length) - settled;
  return settled === 0 ? 0 : Math.floor((paidFor * coinsForLength(length)) / settled);
}
/** Everything a new post of this length earns. */
export const coinsForPost = (length: number) => WRITING_PAY.post + coinsForLength(length);
