import { bareText } from "./bare-text";

/**
 * What an approved post pays: a little for the post, and more for the length. Safe to use in the browser.
 * The shop is priced around this. A 1,500 character reply earns 35 and a 4,000 character solo earns 85,
 * so a rank token (500) is about 14 replies and an OC token (100) is about 3.
 */
export const WRITING_PAY = { post: 5, coins: 2, every: 100 } as const;

/** How much somebody wrote. Formatting, link addresses and pictures do not count, and neither do rows of spaces. */
export const writtenLength = (content: string) => [...bareText(content)].length;
export const coinsForLength = (length: number) => Math.floor(length / WRITING_PAY.every) * WRITING_PAY.coins;
/** Everything a new post of this length earns. */
export const coinsForPost = (length: number) => WRITING_PAY.post + coinsForLength(length);
