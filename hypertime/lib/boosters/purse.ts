import { ApiError } from "../api";
import type { Tx } from "../db";
import { isStrength } from "./perks";
import { readSwitches } from "./state";

/**
 * Coins that came with a boost look and spend like any others, except that they cannot make a character stronger.
 * Somebody who pays for boosts would otherwise have a higher rank the same day, and ranks are for writing.
 *
 * What is left of a balance without them was earned by playing. That part can be below zero, when a post is gone and
 * its coins were spent already. Writing fills it up again, and coins from a boost never do.
 */
type Purse = { coins: number; boostCoins: number };
const earned = (p: Purse) => p.coins - p.boostCoins;

/** How much of somebody's balance can go into a rank, training, a resistance or healing. Below zero while they owe coins. */
export const forStrength = async (purse: Purse) => ((await readSwitches()).anyCoins ? purse.coins : earned(purse));
/** How much of what they have right now came with a boost, for telling them. */
export const fromBoost = (purse: Purse) => Math.min(purse.boostCoins, Math.max(0, purse.coins));

/** What they earned, and what came with a boost. The two add up to their balance. */
export type Split = { earned: number; boost: number };
/** For showing both next to a balance, or null when there is nothing to tell apart. */
export async function splitOf(purse: Purse, tx?: Tx): Promise<Split | null> {
  const boost = fromBoost(purse);
  return boost > 0 && !(await readSwitches(tx)).anyCoins ? { earned: purse.coins - boost, boost } : null;
}

/** One at a time for each player: whatever else touches their coins or what they own waits here. */
export const lockPlayer = (tx: Tx, userId: string) => tx.$queryRaw<Purse[]>`SELECT coins, "boostCoins" FROM users WHERE id = ${userId}::uuid FOR UPDATE`;

/** Takes the price of one thing, or explains why not. Coins from a boost go first, wherever they can be spent. */
export async function charge(tx: Tx, userId: string, cost: number, type: string, what: string): Promise<{ left: number; boostCoins: number; split: Split | null }> {
  // Locks the row first, so two quick clicks take turns and cannot overspend.
  const [purse] = await lockPlayer(tx, userId);
  const strength = isStrength(type);
  const shut = strength && !(await readSwitches(tx)).anyCoins;
  if (purse.coins < cost) throw new ApiError(409, purse.coins < 0 ? `${what} costs ${cost} coins, and you owe ${-purse.coins}.` : `${what} costs ${cost} coins and you have ${purse.coins}.`);
  if (shut && earned(purse) < cost) throw new ApiError(409, `${what} costs ${cost} coins. You have ${purse.coins}, but ${fromBoost(purse)} of them came with your boost, and those cannot make a character stronger.`);
  const boostCoins = strength ? Math.max(0, cost - Math.max(0, earned(purse))) : Math.min(purse.boostCoins, cost);
  await tx.user.update({ where: { id: userId }, data: { coins: { decrement: cost }, boostCoins: { decrement: boostCoins } } });
  const left = purse.coins - cost;
  return { left, boostCoins, split: await splitOf({ coins: left, boostCoins: purse.boostCoins - boostCoins }, tx) };
}
