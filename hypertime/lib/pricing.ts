/**
 * How the shop is priced. Safe to use in the browser.
 *
 * The yardstick is one ordinary reply: 1,500 characters, which is about three paragraphs and a quarter of an hour
 * of typing. It earns 80 coins (see lib/writing-coins.ts). Most people write three to five of them a week.
 *
 *   a treat         under 2 replies: emblems, weapons, outfits, health packs, most fonts
 *   a showpiece     3 to 10 replies: auras, frames, animated scenes, your own banner
 *   another person  3 replies for an original, 7 or 8 for a canon slot
 *   a rank          8 replies for the first (640 coins), then 2 more each time: 8, 10, 12, 14, 16, 18
 *
 * That is 78 replies from the first rank to the last, or about six months at three a week.
 * Training costs a quarter more than the same points from a rank, because the player chooses where they go.
 */
const RISES = ["RANK_UP", "ATTRIBUTE_UP", "RESISTANCE"];

/** What makes a character stronger costs more, the stronger they already are. */
export const risesWithRank = (type: string) => RISES.includes(type);

/** The price in the shop is for the first rank. Every rank after it adds a quarter of that. */
export const priceAtRank = (cost: number, rankOrder: number) => Math.round(cost * (1 + 0.25 * (rankOrder - 1)));
