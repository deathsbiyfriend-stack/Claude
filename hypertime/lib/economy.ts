import { ApiError } from "./api";
import { priceFor } from "./boosters/perks";
import { charge, lockPlayer } from "./boosters/purse";
import { pickStats, type AttributeKey, type StatBlock } from "./attributes";
import { busyWith } from "./fighters";
import { db, type Tx } from "./db";
import { assertPlayed } from "./npcs/guards";
import { cannotResist, clash, readResistances, readWeaknesses, type DamageType, type Origin, type Resistance } from "./powers";
import { priceAtRank, risesWithRank } from "./pricing";
import { getIO, rooms } from "./realtime";
import type { Prisma } from "../generated/prisma/client";
import { RULES } from "./rules";
import type { Sheet } from "./sheet-diff";
import { calculateTotal, getRank, raiseToTotal, rankUp, trainingProblem, type Rank } from "./stats";
import { unlocksBetween } from "./unlocks";
import { fullUntil, type Undo } from "./refunds";
import { REVIEW_PAY, REWARDS, worthNow, writtenLength } from "./writing-coins";

export { REWARDS };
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
  if (paid) coinsChanged(userId);
  return paid;
}

/** Takes back coins that something earned, once it is gone. The balance can go below zero: what they earn next fills that up first. */
export async function takeBack(tx: Tx, userId: string, amount: number, reason: string) {
  if (amount <= 0) return;
  await tx.coinTransaction.create({ data: { userId, amount: -amount, reason } });
  await tx.user.update({ where: { id: userId }, data: { coins: { decrement: amount } } });
}
export const coinsChanged = (userId: string) => void getIO()?.to(rooms.user(userId)).emit("coins:changed");

/**
 * Brings what a post has paid in line with what it says right now, and returns the difference. A post that is up pays for
 * all of it, and one that was sent back holds its coins until it is up again.
 */
export async function settlePost(postId: string): Promise<number> {
  const done = await db.$transaction(async (tx) => {
    // Two edits, or an edit and a delete, at the same moment take turns here, so none of them pays for what is already gone.
    await tx.$queryRaw`SELECT 1 FROM posts WHERE id = ${postId}::uuid FOR UPDATE`;
    const post = await tx.post.findUnique({ where: { id: postId }, select: { authorId: true, content: true, moderationStatus: true, paidLength: true, paidFor: true, paidCoins: true, thread: { select: { title: true } } } });
    if (!post) return null;
    const { authorId, paidLength, paidCoins, moderationStatus: status, thread: { title } } = post;
    const length = writtenLength(post.content);
    const worth = worthNow(post, length);
    const due = status === "APPROVED" ? worth : 0;
    await tx.post.update({ where: { id: postId }, data: { paidCoins: due, ...(status === "APPROVED" && length > paidLength && { paidLength: length, paidFor: worth }) } });
    if (due < paidCoins) await takeBack(tx, authorId, paidCoins - due, status === "DENIED" ? `Sent back for changes: a post in "${title}"` : `Shortened a post in "${title}"`);
    if (due > paidCoins) await tx.coinTransaction.create({ data: { userId: authorId, amount: due - paidCoins, reason: `Wrote ${length.toLocaleString("en-US")} characters in "${title}"` } });
    const first = status === "APPROVED" ? (await tx.coinTransaction.createMany({ data: [{ userId: authorId, amount: REWARDS.postApproved, reason: `Posted in "${title}"`, dedupeKey: `post:${postId}:approved` }], skipDuplicates: true })).count * REWARDS.postApproved : 0;
    const paid = first + Math.max(0, due - paidCoins);
    if (paid > 0) await tx.user.update({ where: { id: authorId }, data: { coins: { increment: paid } } });
    return { authorId, change: first + due - paidCoins };
  });
  if (done && done.change !== 0) coinsChanged(done.authorId);
  return done?.change ?? 0;
}

/** Pays a moderator for one decision, and says how much. Their own work brings them nothing, and neither does going back on what they decided before. */
export async function payReview(reviewerId: string, actionId: string, about: { ownerId: string | null; again: boolean; waited?: boolean }): Promise<number> {
  if (about.ownerId === reviewerId || about.waited === false) return 0;
  const coins = about.again ? REVIEW_PAY.again : REVIEW_PAY.fresh;
  return (await award(reviewerId, coins, about.again ? "Reviewed an edit" : "Reviewed a submission", `moderation:${actionId}`)) ? coins : 0;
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
    include: { stats: true, combatants: { where: busyWith(characterId, ["ACTIVE"]), take: 1 } },
  });
  if (!character?.stats) throw new ApiError(404, "Choose one of your characters.");
  assertPlayed(character, `Nothing in the shop makes ${character.name} stronger, because they are an NPC.`);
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
    // Two clicks at once take turns from here on, so nobody pays for the same thing twice.
    await lockPlayer(tx, userId);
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

    const { left: coins, boostCoins, split } = await charge(tx, userId, cost, item.type, item.name);
    let undo: Undo | null = null;
    const half = item.type === "COSMETIC" && cost < item.cost;
    await tx.coinTransaction.create({ data: { userId, amount: -cost, reason: `Bought ${item.name}${half ? `, for half of ${item.cost} as a booster` : ""}` } });
    if (item.type === "CANON_SLOT") {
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
      if (item.value === 2) {
        held[0] = { ...held[0], tier: "major" };
        undo = { kind: "major" };
      } else {
        if (!input.damageType) throw new ApiError(422, "Choose what they resist.");
        if (held.some((r) => r.type === input.damageType)) throw new ApiError(409, `${character.name} already resists that.`);
        const against = clash(readWeaknesses(character.weaknesses), input.damageType);
        if (against) throw new ApiError(409, against);
        held.push({ type: input.damageType, tier: "minor", origin: input.origin ?? "innate", from: "shop" });
        undo = { kind: "resistance", type: input.damageType };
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
      undo = { kind: "stats", before: pickStats(stats), after: next };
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

    await tx.purchase.create({ data: { userId, itemId: item.id, characterId: undo ? input.characterId : null, name: item.name, type: item.type, cost, boostCoins, undo: undo ?? undefined, fullUntil: fullUntil(new Date()) } });
    return { coins, split, item: { id: item.id, name: item.name, type: item.type, card: item.cosmeticType === "CARD" }, upgraded, resisted };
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
    await lockPlayer(tx, userId);
    const item = await tx.shopItem.findFirst({ where: { id: input.itemId, type: "RANK_UP" } });
    if (!item) throw new ApiError(404, "That item is not for sale.");
    const { character, stats } = await upgradeable(tx, userId, input.characterId);
    const ranks = await getRanks(tx);
    const before = pickStats(stats);
    const up = rankUp(calculateTotal(before), ranks);
    if (!up) throw new ApiError(409, `${character.name} already holds the highest rank.`);
    if (up.next.rankName !== input.to) throw new ApiError(409, `${character.name}’s rank has changed since you opened this page. Reload it and look again.`);

    let paid: { cost: number; boostCoins: number } | null = null;
    if (input.price === null) {
      const { count } = await tx.inventory.updateMany({ where: { userId, itemId: item.id, quantity: { gte: 1 } }, data: { quantity: { decrement: 1 } } });
      if (count === 0) throw new ApiError(409, "You do not have a rank token.");
      await tx.inventory.deleteMany({ where: { userId, itemId: item.id, quantity: { lte: 0 } } });
    } else {
      if (!item.available) throw new ApiError(404, "That item is not for sale.");
      const cost = priceAtRank(item.cost, getRank(stats.total, ranks).order);
      if (cost !== input.price) throw new ApiError(409, `The price has changed to ${cost} coins. Reload the page and look again.`);
      paid = { cost, ...(await charge(tx, userId, cost, item.type, `Raising ${character.name} to ${up.next.rankName}`)) };
      await tx.coinTransaction.create({ data: { userId, amount: -cost, reason: `Raised ${character.name} to ${up.next.rankName}` } });
    }

    const after = raiseToTotal(before, up.target);
    await saveStats(tx, character.id, after, ranks);
    if (paid) await tx.purchase.create({ data: { userId, itemId: item.id, characterId: character.id, name: `Raised to ${up.next.rankName}`, type: item.type, cost: paid.cost, boostCoins: paid.boostCoins, undo: { kind: "stats", before, after } satisfies Undo, fullUntil: fullUntil(new Date()) } });
    const { coins } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { coins: true } });
    return { coins, character: { id: character.id, name: character.name }, before, after, rankBefore: stats.rank, rankAfter: up.next.rankName, unlocked: gained(before, after, ranks) };
  });
}
