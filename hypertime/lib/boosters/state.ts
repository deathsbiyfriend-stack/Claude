import type { Prisma } from "../../generated/prisma/client";
import { db, type Tx } from "../db";

/** Two notes in the same table as Skeets' own settings. Each has one writer, so neither can undo the other. */

/** What an admin decides, in the Boosters tab of the admin page. */
export type Switches = {
  /** Patron and Guardian, for two boosts and three. Until then everybody who boosts is an Ally. */
  higherTiers: boolean;
  /** Lets coins that came with a boost buy rank-ups, training, resistances and healing as well. */
  anyCoins: boolean;
};
/** What Skeets saw on Discord. */
export type Look = {
  at: string | null;
  /** The server's own number of boosts. */
  total: number;
  /** Boosts he could not match with anybody, or below zero when his count is too high. */
  loose: number;
  /** Whether he could see everybody in the server. */
  whole: boolean;
  /** The newest message he has read in the channel where Discord announces boosts. */
  lastMessage: string | null;
};

const read = async <T extends object>(key: string, start: T, tx: Tx | typeof db): Promise<T> => ({ ...start, ...((await tx.discordState.findUnique({ where: { key } }))?.value as Partial<T> | undefined) });
async function write<T extends object>(key: string, value: T) {
  const json = value as unknown as Prisma.InputJsonObject;
  await db.discordState.upsert({ where: { key }, create: { key, value: json }, update: { value: json } });
}

export const readSwitches = (tx: Tx | typeof db = db) => read<Switches>("booster-switches", { higherTiers: false, anyCoins: false }, tx);
export const saveSwitches = async (patch: Partial<Switches>) => write("booster-switches", { ...(await readSwitches()), ...patch });
export const readLook = () => read<Look>("booster-look", { at: null, total: 0, loose: 0, whole: false, lastMessage: null }, db);
export const saveLook = (look: Look) => write("booster-look", look);

/** The highest tier on offer right now. */
export const topTier = (switches: Switches) => (switches.higherTiers ? 3 : 1);
