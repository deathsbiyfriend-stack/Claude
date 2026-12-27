import { ApiError } from "../api";
import type { Tx } from "../db";
import { isStrength } from "./perks";
import { readSwitches } from "./state";

/**
 * Coins that came with a boost look and spend like any others, except that they cannot make a character stronger.
 * Somebody who pays for boosts would otherwise have a higher rank the same day, and ranks are for writing.
 */
type Purse = { coins: number; boostCoins: number };

/** How much of somebody's balance can go into a rank, training, a resistance or healing. */
export const forStrength = async (purse: Purse) => purse.coins - ((await readSwitches()).anyCoins ? 0 : Math.min(purse.boostCoins, purse.coins));

/** Takes the price of one thing, or explains why not. Coins from a boost go first, wherever they can be spent. */
export async function charge(tx: Tx, userId: string, cost: number, type: string, what: string) {
  // Locks the row first, so two quick clicks take turns and cannot overspend.
  const [purse] = await tx.$queryRaw<Purse[]>`SELECT coins, "boostCoins" FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
  const strength = isStrength(type);
  const fromBoosts = Math.min(purse.boostCoins, purse.coins);
  const shut = strength && !(await readSwitches(tx)).anyCoins ? fromBoosts : 0;
  if (purse.coins - shut < cost)
    throw new ApiError(409, purse.coins < cost ? `${what} costs ${cost} coins and you have ${purse.coins}.` : `${what} costs ${cost} coins. You have ${purse.coins}, but ${shut} of them came with your boost, and those cannot make a character stronger.`);
  const left = purse.coins - cost;
  await tx.user.update({ where: { id: userId }, data: { coins: left, boostCoins: Math.min(left, strength ? fromBoosts : Math.max(0, fromBoosts - cost)) } });
  return left;
}
