import { bareText } from "./bare-text";

/**
 * What an approved post pays: a little for the post, and more for the length. Safe to use in the browser.
 * A 1,500 character reply earns 80 and a 4,000 character solo earns 205. The shop is priced around that: see lib/pricing.ts.
 * Characters past `longest` pay nothing, so that no single post can buy a rank.
 */
export const WRITING_PAY = { post: 5, coins: 5, every: 100, longest: 10_000 } as const;

/** How much somebody wrote. Formatting, link addresses and pictures do not count, and neither do rows of spaces. */
export const writtenLength = (content: string) => [...bareText(content)].length;
export const coinsForLength = (length: number) => Math.floor(Math.min(length, WRITING_PAY.longest) / WRITING_PAY.every) * WRITING_PAY.coins;
/** Everything a new post of this length earns. */
export const coinsForPost = (length: number) => WRITING_PAY.post + coinsForLength(length);
