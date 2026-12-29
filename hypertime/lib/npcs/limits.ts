import { ATTRIBUTE_KEYS } from "../attributes";
import { EACH_NPCS, tierInfo } from "../boosters/perks";
import { RULES } from "../rules";

/**
 * NPCs are supporting cast: the butler, the informant, the lieutenant. They have a sheet and a card like anybody, and
 * nothing that belongs to the characters people play. These are the numbers and the words for it, safe in the browser.
 */
export const NPC = {
  /** At most this share of their player's strongest character, and never more than the most. */
  share: 0.5,
  most: 150,
  /** No weaker than this, unless even their most is below it. */
  least: 50,
  /** How many each player can have. Boosting adds to it: see lib/boosters/perks.ts. */
  each: EACH_NPCS,
  /** However many a tier may add one day. */
  ceiling: 20,
  /** Whoever has written this much here since the last time an NPC of theirs was turned down does not wait for a moderator. */
  trustedPosts: 20,
  /** How long a deleted one can be brought back. */
  restoreDays: 30,
} as const;

/** Six attributes, each at the least it can be. Nobody's sheet can add up to less. */
const LOWEST = ATTRIBUTE_KEYS.length * RULES.attributeMin;

/** The most points an NPC can have, from the total of the strongest character its player has in play. */
export const npcStatCap = (ownerTotal: number) => Math.max(LOWEST, Math.min(Math.floor(ownerTotal * NPC.share), NPC.most));
/** The fewest. For most new players that is the same number, so theirs have exactly that many. */
export const npcStatFloor = (cap: number) => Math.min(cap, NPC.least);
export type NpcRange = { floor: number; cap: number };
export const npcRange = (ownerTotal: number): NpcRange => {
  const cap = npcStatCap(ownerTotal);
  return { cap, floor: npcStatFloor(cap) };
};
export const rangeWords = ({ floor, cap }: NpcRange) => (floor === cap ? `exactly ${cap}` : `between ${floor} and ${cap}`);

export const npcCountCap = (tier: number) => Math.min(NPC.each + tierInfo(tier).npcs, NPC.ceiling);

/** Whole days left to bring a deleted one back, counting today. Zero when it is too late. */
export const daysToRestore = (deletedAt: Date | string, now = new Date()) => Math.max(0, Math.ceil(NPC.restoreDays - (now.getTime() - new Date(deletedAt).getTime()) / 86_400_000));

/** The same, in words. */
export const restorable = (days: number) => (days > 0 ? `Restorable for ${days} more ${days === 1 ? "day" : "days"}.` : `It has been more than ${NPC.restoreDays} days, so they cannot be brought back.`);

/** About the ones that belong to nobody in particular. */
export const FORUM_NPCS = "Anybody can write and fight as them. Staff look after their sheets.";

/** What an NPC cannot do, wherever that has to be said. */
export const NPC_CANNOT = "They have no phone or Pulse, cannot rank up, train or hold an immunity, and have no place in the ranking.";
export const NPC_ABOUT = `NPCs are supporting cast for your stories: a butler, an informant, a villain’s right hand. They can have a card, post in threads, fight and be on the Time Stream. ${NPC_CANNOT}`;
