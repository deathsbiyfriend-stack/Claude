import { ApiError } from "./api";
import { priceFor } from "./boosters/perks";
import { charge } from "./boosters/purse";
import { pickStats, type AttributeKey, type StatBlock } from "./attributes";
import { db, type Tx } from "./db";
import { cannotResist, clash, readResistances, readWeaknesses, type DamageType, type Origin, type Resistance } from "./powers";
import { priceAtRank, risesWithRank } from "./pricing";
import { getIO, rooms } from "./realtime";
import type { Prisma } from "../generated/prisma/client";
import { RULES } from "./rules";
import type { Sheet } from "./sheet-diff";
import { calculateTotal, getRank, raiseToTotal, rankUp, trainingProblem, type Rank } from "./stats";
import { unlocksBetween } from "./unlocks";
import { coinsForLength, writtenLength, WRITING_PAY } from "./writing-coins";

export const REWARDS = { characterApproved: 100, postApproved: WRITING_PAY.post, threadMilestone: 50, moderationAction: 2 } as const;
export const MILESTONE_REPLIES = 10;

/**
 * Adds coins and writes the ledger row in one step. `dedupeKey` is unique in the database, so the
 * same event can never pay twice, even if two moderators approve at the same moment.
 */
export async function award(userId: string, amount: number, reason: string, dedupeKey: string): Promise<boolean> {
  const paid = await db.$transaction(async (tx) => {
    const { count } = await tx.coinTransaction.createMany({ data: [{ userId, amount, reason, dedupeKey }], skipDuplicates: true });
    if (count === 0) return false;
    await tx.user.update({ where: { id: userId }, data: { coins: { increment: amount } } });
    return true;
  });
  if (paid) getIO()?.to(rooms.user(userId)).emit("coins:changed");
  return paid;
}

/** Pays for the length of a post, once. An edit that makes it longer pays for the difference. Returns the coins paid. */
export async function payForWriting(post: { id: string; authorId: string; content: string; paidLength: number }, title: string): Promise<number> {
  const length = writtenLength(post.content);
  const amount = coinsForLength(length) - coinsForLength(post.paidLength);
  if (amount <= 0) return 0;
  const paid = await db.$transaction(async (tx) => {
    // Two approvals at the same moment both read the old length, and only one of them still finds it here.
    const { count } = await tx.post.updateMany({ where: { id: post.id, paidLength: post.paidLength }, data: { paidLength: length } });
    if (count === 0) return false;
    await tx.coinTransaction.create({ data: { userId: post.authorId, amount, reason: `Wrote ${length.toLocaleString("en-US")} characters in "${title}"` } });
    await tx.user.update({ where: { id: post.authorId }, data: { coins: { increment: amount } } });
    return true;
  });
  if (!paid) return 0;
  getIO()?.to(rooms.user(post.authorId)).emit("coins:changed");
  return amount;
}

export async function getRanks(tx: Tx | typeof db = db): Promise<Rank[]> {
  return tx.rankThreshold.findMany({ orderBy: { order: "asc" } });
}

export async function saveStats(tx: Tx, characterId: string, stats: StatBlock, ranks: Rank[]) {
  const total = calculateTotal(stats);
  // Bought points are not an edit, so the last reviewed sheet moves with them.
  const character = await tx.character.findUnique({ where: { id: characterId }, select: { reviewedSheet: true } });
  const sheet = character?.reviewedSheet as Sheet | null | undefined;
  if (sheet) await tx.character.update({ where: { id: characterId }, data: { reviewedSheet: { ...sheet, stats } } });
  return tx.characterStats.update({ where: { characterId }, data: { ...stats, total, rank: getRank(total, ranks).rankName } });
}

/** The character, if it is this user's, approved, and not in the middle of a fight. */
async function upgradeable(tx: Tx, userId: string, characterId: string) {
  const character = await tx.character.findFirst({
    where: { id: characterId, userId },
    include: { stats: true, combatants: { where: { encounter: { status: "ACTIVE" } }, take: 1 } },
  });
  if (!character?.stats) throw new ApiError(404, "Choose one of your characters.");
  if (!character.approved) throw new ApiError(409, `${character.name} has to be approved before you can upgrade them.`);
  if (character.combatants.length > 0) throw new ApiError(409, `${character.name} is in a fight. Finish it before upgrading.`);
  return { character, stats: character.stats };
}

/** New pieces are for boosters first. Everybody else does not see them until then. */
export const onSaleTo = (viewer: { boosterTier: number } | null) => (viewer && viewer.boosterTier > 0 ? {} : { AND: [{ OR: [{ earlyUntil: null }, { earlyUntil: { lte: new Date() } }] }] }) satisfies Prisma.ShopItemWhereInput;

export async function buyItem(userId: string, input: { itemId: string; characterId?: string | null; attribute?: AttributeKey | null; damageType?: DamageType | null; origin?: Origin | null }) {
  return db.$transaction(async (tx) => {
    const item = await tx.shopItem.findUnique({ where: { id: input.itemId } });
    if (!item || !item.available) throw new ApiError(404, "That item is not for sale.");

    // Trophies are in the stock table so that they can be owned. Even an admin who puts one on sale by mistake cannot sell it.
    if ((item.design as { trophy?: boolean } | null)?.trophy) throw new ApiError(404, "Trophies are given out by staff. They are not for sale.");
    const { boosterTier } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { boosterTier: true } });
    if (item.earlyUntil && item.earlyUntil > new Date() && boosterTier === 0) throw new ApiError(403, `${item.name} is for boosters until ${item.earlyUntil.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}, and for everybody after that.`);
    if (item.type === "COSMETIC") {
      const owned = await tx.inventory.findUnique({ where: { userId_itemId: { userId, itemId: item.id } } });
      if (owned) throw new ApiError(409, `You already own ${item.name}.`);
    }

    if (item.type === "RANK_UP") throw new ApiError(422, "Choose who ranks up, in the shop or on the character’s page.");
    // What makes a character stronger costs more at a higher rank.
    let cost = priceFor(item, boosterTier);
    if (risesWithRank(item.type)) {
      if (!input.characterId) throw new ApiError(422, "Choose a character.");
      const { stats } = await upgradeable(tx, userId, input.characterId);
      cost = priceAtRank(item.cost, getRank(stats.total, await getRanks(tx)).order);
    }

    const coins = await charge(tx, userId, cost, item.type, item.name);
    const half = item.type === "COSMETIC" && cost < item.cost;
    await tx.coinTransaction.create({ data: { userId, amount: -cost, reason: `Bought ${item.name}${half ? `, for half of ${item.cost} as a booster` : ""}` } });
    if (item.type === "CANON_SLOT") {
      // Checked after paying, because that locked the player's row: two clicks at once now take turns.
      const held = await tx.inventory.aggregate({ where: { userId, item: { type: "CANON_SLOT" } }, _sum: { quantity: true } });
      if (RULES.canonFree + (held._sum.quantity ?? 0) >= RULES.canonMax) throw new ApiError(409, `You already have all ${RULES.canonMax} canon slots.`);
    }

    let upgraded: { name: string; attribute: AttributeKey; from: number; to: number; rankBefore: string; rankAfter: string; unlocked: string[] } | null = null;
    let resisted: { name: string; held: Resistance[] } | null = null;
    if (item.type === "RESISTANCE") {
      const { character } = await upgradeable(tx, userId, input.characterId!);
      const held = readResistances(character.resistances);
      const problem = cannotResist(held, item.value);
      if (problem) throw new ApiError(409, `${character.name}: ${problem}.`);
      if (item.value === 2) held[0] = { ...held[0], tier: "major" };
      else {
        if (!input.damageType) throw new ApiError(422, "Choose what they resist.");
        if (held.some((r) => r.type === input.damageType)) throw new ApiError(409, `${character.name} already resists that.`);
        const against = clash(readWeaknesses(character.weaknesses), input.damageType);
        if (against) throw new ApiError(409, against);
        held.push({ type: input.damageType, tier: "minor", origin: input.origin ?? "innate", from: "shop" });
      }
      await tx.character.update({ where: { id: character.id }, data: { resistances: held } });
      resisted = { name: character.name, held };
    } else if (item.type === "ATTRIBUTE_UP") {
      if (!input.characterId || !input.attribute) throw new ApiError(422, "Choose a character and an attribute.");
      const { character, stats } = await upgradeable(tx, userId, input.characterId);
      const ranks = await getRanks(tx);
      const problem = trainingProblem(character.name, stats.total, item.value, ranks);
      if (problem) throw new ApiError(409, `${problem}.`);
      const next = pickStats(stats);
      next[input.attribute] += item.value;
      const saved = await saveStats(tx, character.id, next, ranks);
      upgraded = { name: character.name, attribute: input.attribute, from: stats[input.attribute], to: next[input.attribute], rankBefore: stats.rank, rankAfter: saved.rank, unlocked: gained(stats, next, ranks) };
    } else {
      await tx.inventory.upsert({
        where: { userId_itemId: { userId, itemId: item.id } },
        create: { userId, itemId: item.id },
        update: { quantity: { increment: 1 } },
      });
    }

    return { coins, item: { id: item.id, name: item.name, type: item.type, card: item.cosmeticType === "CARD" }, upgraded, resisted };
  });
}

const gained = (before: StatBlock, after: StatBlock, ranks: Rank[]) => unlocksBetween(getRank(calculateTotal(before), ranks).order, getRank(calculateTotal(after), ranks).order);

/**
 * Moves a character up one rank, for coins or for a rank token the player already holds. `to` and `price` are what they were
 * shown, and no price means a token. If either has changed since, nothing is spent: a second tap must not buy the rank after.
 */
export async function buyRank(userId: string, input: { itemId: string; characterId: string; to: string; price: number | null }) {
  return db.$transaction(async (tx) => {
    // Two taps at once take turns, so the second one sees the rank the first one bought.
    await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
    const item = await tx.shopItem.findFirst({ where: { id: input.itemId, type: "RANK_UP" } });
    if (!item) throw new ApiError(404, "That item is not for sale.");
    const { character, stats } = await upgradeable(tx, userId, input.characterId);
    const ranks = await getRanks(tx);
    const before = pickStats(stats);
    const up = rankUp(calculateTotal(before), ranks);
    if (!up) throw new ApiError(409, `${character.name} already holds the highest rank.`);
    if (up.next.rankName !== input.to) throw new ApiError(409, `${character.name}’s rank has changed since you opened this page. Reload it and look again.`);

    if (input.price === null) {
      const { count } = await tx.inventory.updateMany({ where: { userId, itemId: item.id, quantity: { gte: 1 } }, data: { quantity: { decrement: 1 } } });
      if (count === 0) throw new ApiError(409, "You do not have a rank token.");
      await tx.inventory.deleteMany({ where: { userId, itemId: item.id, quantity: { lte: 0 } } });
    } else {
      if (!item.available) throw new ApiError(404, "That item is not for sale.");
      const cost = priceAtRank(item.cost, getRank(stats.total, ranks).order);
      if (cost !== input.price) throw new ApiError(409, `The price has changed to ${cost} coins. Reload the page and look again.`);
      await charge(tx, userId, cost, item.type, `Raising ${character.name} to ${up.next.rankName}`);
      await tx.coinTransaction.create({ data: { userId, amount: -cost, reason: `Raised ${character.name} to ${up.next.rankName}` } });
    }

    const after = raiseToTotal(before, up.target);
    await saveStats(tx, character.id, after, ranks);
    const { coins } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { coins: true } });
    return { coins, character: { id: character.id, name: character.name }, before, after, rankBefore: stats.rank, rankAfter: up.next.rankName, unlocked: gained(before, after, ranks) };
  });
}
