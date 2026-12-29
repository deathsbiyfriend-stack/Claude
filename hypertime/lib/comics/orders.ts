import type { z } from "zod";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { audit } from "../moderation";
import { notify } from "../notify";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import { isAdult, onShelf, readable, requireReadable } from "./access";
import { fromTemplate } from "./cover-design";
import { COMICS } from "./kinds";
import { ownPicture } from "./pictures";
import { printLater } from "./print";
import type { entriesSchema, entrySchema, imprintSchema, progressSchema, readingOrderSchema, tradePatchSchema, tradeSchema } from "./schemas";

/** Lists of issues from more than one comic: reading orders, which anybody can put together, and trade paperbacks, which are for the people who made them. And bookmarks. */

const MOST = { orders: 30, trades: 30 };

async function requireOrder(tx: Tx | typeof db, viewer: Viewer, id: string) {
  const order = await tx.comicReadingOrder.findUnique({ where: { id } });
  if (!order) throw new ApiError(404, "That reading order does not exist.");
  if (order.curatorId !== viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Only the person who made this reading order can change it.");
  return order;
}
export async function createOrder(viewer: Viewer, input: z.output<typeof readingOrderSchema>) {
  if (!takeToken(`comic-order:${viewer.id}`, 10, 60 * 60_000)) throw new ApiError(429, "That is a lot of reading orders for one hour. Try again later.");
  if ((await db.comicReadingOrder.count({ where: { curatorId: viewer.id } })) >= MOST.orders) throw new ApiError(409, `You have ${MOST.orders} reading orders already.`);
  return db.comicReadingOrder.create({ data: { ...input, curatorId: viewer.id }, select: { id: true } });
}
export async function updateOrder(viewer: Viewer, id: string, input: Partial<z.output<typeof readingOrderSchema>>) {
  await requireOrder(db, viewer, id);
  await db.comicReadingOrder.update({ where: { id }, data: input });
  return { id };
}
export async function deleteOrder(viewer: Viewer, id: string, reason?: string | null) {
  const order = await db.comicReadingOrder.findUnique({ where: { id } });
  if (!order) throw new ApiError(404, "That reading order is already gone.");
  const mine = order.curatorId === viewer.id;
  if (!mine && !isMod(viewer)) throw new ApiError(403, "Only the person who made this reading order can delete it.");
  await db.comicReadingOrder.delete({ where: { id } });
  if (!mine) {
    await audit(viewer.id, { targetType: "COMIC_ORDER", targetId: id, action: "COMIC_ORDER_REMOVE", comment: [order.title, reason].filter(Boolean).join(". ") });
    await notify(order.curatorId, { type: "MODERATION", title: `Your reading order "${order.title}" was removed`, body: reason ?? "A moderator took it down.", href: "/comics/reading-orders" });
  }
  return { id };
}

/** Issues this person can read, so nobody adds something that is not out. What was in there already stays. */
async function checkIssues(tx: Tx, viewer: Viewer, ids: string[], known: string[], where: Prisma.ComicIssueWhereInput = {}, message = "One of these issues is not out, so it cannot go in.") {
  const added = [...new Set(ids)].filter((id) => !known.includes(id));
  if (new Set(ids).size < ids.length) throw new ApiError(409, "An issue can be in the list once.");
  if (added.length > 0 && (await tx.comicIssue.count({ where: { id: { in: added }, run: onShelf(await isAdult(viewer)), ...readable, ...where } })) < added.length) throw new ApiError(422, message);
}
export async function addEntry(viewer: Viewer, orderId: string, input: z.output<typeof entrySchema>) {
  return db.$transaction(async (tx) => {
    await requireOrder(tx, viewer, orderId);
    const entries = await tx.comicReadingOrderEntry.findMany({ where: { orderId }, select: { issueId: true, position: true } });
    if (entries.some((e) => e.issueId === input.issueId)) throw new ApiError(409, "That issue is in this reading order already.");
    if (entries.length >= COMICS.orderEntries) throw new ApiError(409, `A reading order holds at most ${COMICS.orderEntries} issues.`);
    await checkIssues(tx, viewer, [input.issueId], []);
    return tx.comicReadingOrderEntry.create({ data: { orderId, ...input, position: Math.max(-1, ...entries.map((e) => e.position)) + 1 }, select: { id: true } });
  });
}
export async function removeEntry(viewer: Viewer, orderId: string, entryId: string) {
  await requireOrder(db, viewer, orderId);
  const { count } = await db.comicReadingOrderEntry.deleteMany({ where: { id: entryId, orderId } });
  if (count === 0) throw new ApiError(404, "That issue is already out of the list.");
  return { id: entryId };
}
/** The whole list at once, in its new order. */
export async function saveEntries(viewer: Viewer, orderId: string, { entries }: z.output<typeof entriesSchema>) {
  await db.$transaction(async (tx) => {
    await requireOrder(tx, viewer, orderId);
    const known = await tx.comicReadingOrderEntry.findMany({ where: { orderId }, select: { issueId: true } });
    await checkIssues(tx, viewer, entries.map((e) => e.issueId), known.map((k) => k.issueId));
    await tx.comicReadingOrderEntry.deleteMany({ where: { orderId } });
    await tx.comicReadingOrderEntry.createMany({ data: entries.map((e, position) => ({ orderId, ...e, position })) });
    await tx.comicReadingOrder.update({ where: { id: orderId }, data: { updatedAt: new Date() } });
  });
  return { id: orderId };
}
export async function markOfficial(viewer: Viewer, id: string, official: boolean) {
  const order = await db.comicReadingOrder.update({ where: { id }, data: { isOfficial: official }, select: { title: true, curatorId: true } });
  await audit(viewer.id, { targetType: "COMIC_ORDER", targetId: id, action: official ? "COMIC_ORDER_OFFICIAL" : "COMIC_ORDER_UNOFFICIAL", comment: order.title });
  if (official && order.curatorId !== viewer.id) await notify(order.curatorId, { type: "COMIC", title: `"${order.title}" is an official reading order`, body: "The moderators put it on the front of the rack.", href: `/comics/reading-orders/${id}` });
  return { official };
}
export async function voteOrder(viewer: Viewer, id: string, helpful: boolean | null) {
  const order = await db.comicReadingOrder.findUnique({ where: { id }, select: { curatorId: true } });
  if (!order) throw new ApiError(404, "That reading order does not exist.");
  if (order.curatorId === viewer.id) throw new ApiError(403, "It is your own reading order. Let the others say how it is.");
  const key = { orderId_userId: { orderId: id, userId: viewer.id } };
  if (helpful === null) await db.comicOrderVote.deleteMany({ where: { orderId: id, userId: viewer.id } });
  else await db.comicOrderVote.upsert({ where: key, create: { orderId: id, userId: viewer.id, helpful }, update: { helpful } });
  const [up, down] = await Promise.all([true, false].map((h) => db.comicOrderVote.count({ where: { orderId: id, helpful: h } })));
  return { up, down, mine: helpful };
}

// ---- Trade paperbacks

export async function requireTrade(tx: Tx | typeof db, viewer: Viewer, id: string) {
  const trade = await tx.comicTradePaperback.findUnique({ where: { id }, include: { entries: { select: { issueId: true, position: true } } } });
  if (!trade) throw new ApiError(404, "That trade paperback does not exist.");
  if (trade.ownerId !== viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Only the person who made this book can change it.");
  return trade;
}
/** A book collects what its maker had a hand in: comics they own, and comics they are credited in. */
const myWork = (viewer: Viewer): Prisma.ComicIssueWhereInput => (viewer.role === "ADMIN" ? {} : { OR: [{ run: { ownerId: viewer.id } }, { run: { credits: { some: { userId: viewer.id } } } }] });
const NOT_MINE = "A trade paperback collects comics of your own, and comics you are credited in. For anything else, make a reading order.";

export async function createTrade(viewer: Viewer, input: z.output<typeof tradeSchema>) {
  if (!takeToken(`comic-trade:${viewer.id}`, 10, 60 * 60_000)) throw new ApiError(429, "That is a lot of books for one hour. Try again later.");
  const made = await db.$transaction(async (tx) => {
    if ((await tx.comicTradePaperback.count({ where: { ownerId: viewer.id } })) >= MOST.trades) throw new ApiError(409, `You have ${MOST.trades} trade paperbacks already.`);
    const design = fromTemplate("CONTEMPORARY", { title: input.title });
    design.book = true;
    design.logo.subtitle = input.subtitle?.slice(0, 70) ?? "";
    design.dress.number = String(input.volumeNumber);
    const cover = await tx.comicCover.create({ data: { ownerId: viewer.id, name: input.title.slice(0, 60), layout: "CONTEMPORARY", layersJson: design as unknown as Prisma.InputJsonValue, accentColor: design.logo.fill, secondaryColor: design.backdrop.to }, select: { id: true } });
    return tx.comicTradePaperback.create({ data: { ...input, ownerId: viewer.id, coverId: cover.id }, select: { id: true, coverId: true } });
  });
  return { id: made.id, coverId: made.coverId! };
}
export async function updateTrade(viewer: Viewer, id: string, { issues, ...input }: z.output<typeof tradePatchSchema>) {
  await db.$transaction(async (tx) => {
    const trade = await requireTrade(tx, viewer, id);
    if (input.coverId && !(await tx.comicCover.count({ where: { id: input.coverId, ownerId: trade.ownerId } }))) throw new ApiError(422, "That cover is not one of yours.");
    if (issues) {
      await checkIssues(tx, viewer, issues, trade.entries.map((e) => e.issueId), myWork(viewer), NOT_MINE);
      await tx.comicTradeEntry.deleteMany({ where: { tradeId: id } });
      await tx.comicTradeEntry.createMany({ data: issues.map((issueId, position) => ({ tradeId: id, issueId, position })) });
    }
    await tx.comicTradePaperback.update({ where: { id }, data: input });
  });
  return { id };
}
export async function addTradeEntry(viewer: Viewer, tradeId: string, issueId: string) {
  return db.$transaction(async (tx) => {
    const trade = await requireTrade(tx, viewer, tradeId);
    if (trade.entries.some((e) => e.issueId === issueId)) throw new ApiError(409, "That issue is in this book already.");
    if (trade.entries.length >= 100) throw new ApiError(409, "A book holds at most a hundred issues.");
    await checkIssues(tx, viewer, [issueId], [], myWork(viewer), NOT_MINE);
    return tx.comicTradeEntry.create({ data: { tradeId, issueId, position: Math.max(-1, ...trade.entries.map((e) => e.position)) + 1 }, select: { id: true } });
  });
}
export async function removeTradeEntry(viewer: Viewer, tradeId: string, entryId: string) {
  await requireTrade(db, viewer, tradeId);
  const { count } = await db.comicTradeEntry.deleteMany({ where: { id: entryId, tradeId } });
  if (count === 0) throw new ApiError(404, "That issue is already out of the book.");
  return { id: entryId };
}
export async function deleteTrade(viewer: Viewer, id: string, reason?: string | null) {
  const trade = await db.comicTradePaperback.findUnique({ where: { id }, select: { title: true, ownerId: true } });
  if (!trade) throw new ApiError(404, "That trade paperback is already gone.");
  const mine = trade.ownerId === viewer.id;
  if (!mine && !isMod(viewer)) throw new ApiError(403, "Only the person who made this book can delete it.");
  await db.comicTradePaperback.delete({ where: { id } });
  if (!mine) {
    await audit(viewer.id, { targetType: "COMIC_TRADE", targetId: id, action: "COMIC_TRADE_REMOVE", comment: [trade.title, reason].filter(Boolean).join(". ") });
    await notify(trade.ownerId, { type: "MODERATION", title: `Your trade paperback "${trade.title}" was removed`, body: reason ?? "A moderator took it down.", href: "/me/shelf" });
  }
  return { id };
}

// ---- Imprints

export async function createImprint(viewer: Viewer, input: z.output<typeof imprintSchema>) {
  if ((await db.comicSubImprint.count({ where: { ownerId: viewer.id } })) >= COMICS.imprints) throw new ApiError(409, `You have ${COMICS.imprints} imprints already.`);
  await ownPicture(db, viewer, input.logoId);
  if (await db.comicSubImprint.count({ where: { ownerId: viewer.id, name: input.name } })) throw new ApiError(409, "You have an imprint with that name.", { name: "Choose another name." });
  return db.comicSubImprint.create({ data: { ownerId: viewer.id, ...input }, select: { id: true } });
}
async function requireImprint(viewer: Viewer, id: string) {
  const imprint = await db.comicSubImprint.findUnique({ where: { id } });
  if (!imprint || (imprint.ownerId !== viewer.id && viewer.role !== "ADMIN")) throw new ApiError(404, "That imprint is not one of yours.");
  return imprint;
}
export async function updateImprint(viewer: Viewer, id: string, input: Partial<z.output<typeof imprintSchema>>) {
  const imprint = await requireImprint(viewer, id);
  if (input.logoId && input.logoId !== imprint.logoId) await ownPicture(db, viewer, input.logoId);
  await db.comicSubImprint.update({ where: { id }, data: input });
  printLater({ imprintId: id });
  return { id };
}
export async function deleteImprint(viewer: Viewer, id: string) {
  await requireImprint(viewer, id);
  const runs = await db.comicRun.findMany({ where: { subImprintId: id }, select: { id: true } });
  await db.comicSubImprint.delete({ where: { id } });
  for (const r of runs) printLater({ runId: r.id });
  return { id };
}

// ---- Bookmarks and pull lists

export type Reading = { runId: string } | { orderId: string } | { tradeId: string };
const markKey = (userId: string, at: Reading): Prisma.ComicReadingProgressWhereUniqueInput => ("runId" in at ? { userId_runId: { userId, runId: at.runId } } : "orderId" in at ? { userId_orderId: { userId, orderId: at.orderId } } : { userId_tradeId: { userId, tradeId: at.tradeId } });
/** Where this reader is. An issue counts as read once they have been on its last page. */
export async function bookmark(viewer: Viewer, at: Reading) {
  const mark = await db.comicReadingProgress.findUnique({ where: markKey(viewer.id, at), select: { issueId: true, place: true, read: true, updatedAt: true } });
  return mark ?? { issueId: null, place: 0, read: [] as string[], updatedAt: null };
}
/** Where to open a list of issues: at their page, or at the next issue they have not read once that one is finished. */
export function leftOff(ids: string[], mark: { issueId: string | null; place: number; read: string[] } | null) {
  if (!mark?.issueId || !ids.includes(mark.issueId) || ids.every((id) => mark.read.includes(id))) return null;
  const done = mark.read.includes(mark.issueId) && mark.place >= 1;
  const next = done ? ids.slice(ids.indexOf(mark.issueId) + 1).find((id) => !mark.read.includes(id)) : null;
  return next ? { issueId: next, place: 0 } : { issueId: mark.issueId, place: mark.place };
}
export async function saveBookmark(viewer: Viewer, at: Reading, { issueId, place, done }: z.output<typeof progressSchema>) {
  const inside: Prisma.ComicIssueWhereInput = "runId" in at ? { runId: at.runId } : "orderId" in at ? { orderEntries: { some: { orderId: at.orderId } } } : { tradeEntries: { some: { tradeId: at.tradeId } } };
  const issue = await db.comicIssue.findFirst({ where: { id: issueId, ...inside }, select: { runId: true } });
  if (!issue) throw new ApiError(404, "That issue is not part of this.");
  await requireReadable(issue.runId, viewer);
  const key = markKey(viewer.id, at);
  const old = await db.comicReadingProgress.findUnique({ where: key, select: { read: true } });
  const read = done && !old?.read.includes(issueId) ? [...(old?.read ?? []), issueId] : (old?.read ?? []);
  await db.comicReadingProgress.upsert({ where: key, create: { userId: viewer.id, ...at, issueId, place, read }, update: { issueId, place, read } });
  return { read };
}
export async function togglePull(viewer: Viewer, runId: string) {
  await requireReadable(runId, viewer);
  const { count } = await db.comicSubscription.deleteMany({ where: { userId: viewer.id, runId } });
  if (count > 0) return { pulling: false };
  if (!(await db.comicRun.count({ where: { id: runId, ...onShelf(true) } }))) throw new ApiError(403, "This comic is not out yet.");
  await db.comicSubscription.createMany({ data: [{ userId: viewer.id, runId }], skipDuplicates: true });
  return { pulling: true };
}
