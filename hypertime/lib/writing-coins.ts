import { bareText } from "./bare-text";

/** What writing pays: this many coins for this many characters. Safe to use in the browser. */
export const WRITING_PAY = { coins: 10, every: 100 } as const;

/** How much somebody wrote. Formatting, link addresses and pictures do not count, and neither do rows of spaces. */
export const writtenLength = (content: string) => [...bareText(content)].length;
export const coinsForLength = (length: number) => Math.floor(length / WRITING_PAY.every) * WRITING_PAY.coins;
