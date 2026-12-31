import type { z } from "zod";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { award } from "../economy";
import { audit } from "../moderation";
import { notify, queueChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import type { ComicVoteKind } from "../../generated/prisma/enums";
import { onShelf, requireReadable } from "./access";
import { openCover } from "./covers";
import { COMICS, IN_PRINT, monthName, monthOf } from "./kinds";
import type { noPrizeSchema, pickSchema } from "./schemas";

/** What readers can win and vote for: No-Prizes, the Cover of the Month and the Letter of the Month. And what the moderators put on the newsstand. */

/** Covers that hang on a comic that is out. One that has won already lets the others have a turn. */
export const inTheRunning = (adult: boolean): Prisma.ComicCoverWhereInput => {
  const run = onShelf(adult);
  return { ...openCover, wins: { none: {} }, AND: { OR: [{ runs: { some: run } }, { issues: { some: { run } } }, { variants: { some: { run } } }] } };
};
export const lettersInTheRunning = (adult: boolean): Prisma.ComicLetterWhereInput => ({ status: "PUBLISHED", reportedAt: null, wins: { none: {} }, run: { ...onShelf(adult), status: { in: [...IN_PRINT] } } });

/** One vote a month for a cover, and one for a letter. Voting again moves it, and voting for the same one takes it back. */
export async function vote(viewer: Viewer, kind: ComicVoteKind, id: string, adult: boolean, now = new Date()) {
  const about = kind === "COVER" ? await db.comicCover.findFirst({ where: { id, ...inTheRunning(adult) }, select: { ownerId: true } }) : await db.comicLetter.findFirst({ where: { id, ...lettersInTheRunning(adult) }, select: { authorId: true } });
  if (!about) throw new ApiError(404, kind === "COVER" ? "That cover is not in the running." : "That letter is not in the running.");
  if (("ownerId" in about ? about.ownerId : about.authorId) === viewer.id) throw new ApiError(403, "Nobody votes for themselves here. Not even Superman.");
  const month = monthOf(now);
  const pick = kind === "COVER" ? { coverId: id } : { letterId: id };
  const key = { userId_kind_month: { userId: viewer.id, kind, month } };
  const old = await db.comicVote.findUnique({ where: key });
  if (old && (old.coverId ?? old.letterId) === id) {
    await db.comicVote.deleteMany({ where: { id: old.id } });
    return { voted: null };
  }
  await db.comicVote.upsert({ where: key, create: { userId: viewer.id, kind, month, ...pick }, update: { ...pick, createdAt: now } });
  return { voted: id };
}

const PRIZE = { COVER: { award: "COVER_OF_THE_MONTH", name: "Cover of the Month" }, LETTER: { award: "LETTER_OF_THE_MONTH", name: "Letter of the Month" } } as const;
/**
 * Counts the votes of every month that is over. Of two with as many votes, the one that had them first wins.
 * Something that has left the shelves since cannot win, so the next one does.
 */
export async function settleMonths(now = new Date()) {
  const months = await db.comicVote.findMany({ where: { month: { lt: monthOf(now) } }, distinct: ["kind", "month"], orderBy: { month: "asc" }, select: { kind: true, month: true } });
  if (months.length === 0) return 0;
  const done = new Set((await db.comicWinner.findMany({ where: { month: { in: months.map((m) => m.month) } }, select: { kind: true, month: true } })).map((w) => w.kind + w.month));
  let settled = 0;
  for (const { kind, month } of months) if (!done.has(kind + month) && (await settle(kind, month))) settled++;
  return settled;
}
async function settle(kind: ComicVoteKind, month: string) {
  const votes = await db.comicVote.findMany({ where: { kind, month }, orderBy: { createdAt: "asc" }, select: { coverId: true, letterId: true, createdAt: true } });
  const tally = new Map<string, { count: number; last: number }>();
  for (const v of votes) {
    const id = (v.coverId ?? v.letterId)!;
    tally.set(id, { count: (tally.get(id)?.count ?? 0) + 1, last: v.createdAt.getTime() });
  }
  const ranked = [...tally].sort(([, a], [, b]) => b.count - a.count || a.last - b.last);
  for (const [id, { count }] of ranked) {
    const found = kind === "COVER" ? await coverUp(id) : await letterUp(id);
    if (!found) continue;
    const { userId, username, title, runId, href } = found;
    const { count: made } = await db.comicWinner.createMany({ data: [{ kind, month, votes: count, title, username, runId, ...(kind === "COVER" ? { coverId: id } : { letterId: id }) }], skipDuplicates: true });
    if (made === 0) return false;
    const prize = PRIZE[kind];
    await db.comicAward.createMany({ data: [{ userId, kind: prize.award, aboutId: id, title: `${prize.name}, ${monthName(month)}`, href }], skipDuplicates: true });
    await award(userId, COMICS.prize, `${prize.name}, ${monthName(month)}`, `comic:${kind}:${month}`);
    await notify(userId, { type: "COMIC", title: `You won ${prize.name}`, body: `"${title}" got the most votes in ${monthName(month)}. That is ${COMICS.prize} coins, and a badge for your profile.`, href });
    return true;
  }
  return false;
}
async function coverUp(id: string) {
  const run = onShelf(true);
  const cover = await db.comicCover.findFirst({ where: { id, ...inTheRunning(true) }, select: { name: true, owner: { select: { id: true, username: true } }, runs: { where: run, take: 1, select: { id: true, title: true } }, issues: { where: { run }, take: 1, select: { issueNumber: true, run: { select: { id: true, title: true } } } }, variants: { where: { run }, take: 1, select: { run: { select: { id: true, title: true } } } } } });
  if (!cover) return null;
  const [issue] = cover.issues;
  const home = cover.runs[0] ?? issue?.run ?? cover.variants[0].run;
  return { userId: cover.owner.id, username: cover.owner.username, title: cover.runs[0] ? home.title : issue ? `${home.title} #${issue.issueNumber}` : `${home.title}: ${cover.name}`, runId: home.id, href: "/comics/cover-of-the-month" };
}
async function letterUp(id: string) {
  const letter = await db.comicLetter.findFirst({ where: { id, ...lettersInTheRunning(true) }, select: { subject: true, author: { select: { id: true, username: true } }, run: { select: { id: true, title: true } } } });
  if (!letter) return null;
  return { userId: letter.author.id, username: letter.author.username, title: letter.subject ?? `A letter to ${letter.run.title}`, runId: letter.run.id, href: `/comics/runs/${letter.run.id}#letters` };
}

/** Somebody spotted that something does not add up. Three a month, so that it stays a game. */
export async function reportError(viewer: Viewer, input: z.output<typeof noPrizeSchema>, now = new Date()) {
  const run = await requireReadable(input.runId, viewer);
  if (!(await db.comicRun.count({ where: { id: input.runId, ...onShelf(true) } }))) throw new ApiError(403, "This comic is not out yet. It may still be fixed.");
  if (run.ownerId === viewer.id || run.credits.some((c) => c.userId === viewer.id)) throw new ApiError(403, "You worked on this comic, so you knew. No-Prizes are for its readers.");
  if (input.issueId && !(await db.comicIssue.count({ where: { id: input.issueId, runId: input.runId } }))) throw new ApiError(422, "That issue is not part of this comic.");
  const report = await db.$transaction(async (tx: Tx) => {
    await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${viewer.id}::uuid FOR UPDATE`;
    if ((await tx.comicNoPrize.count({ where: { reporterId: viewer.id, createdAt: { gte: new Date(`${monthOf(now)}-01T00:00:00Z`) } } })) >= COMICS.noPrizesPerMonth) throw new ApiError(429, `You can send in ${COMICS.noPrizesPerMonth} a month. Keep this one for the next.`);
    return tx.comicNoPrize.create({ data: { reporterId: viewer.id, ...input }, select: { id: true } });
  });
  queueChanged();
  return report;
}
/** The verdict of a moderator. */
export async function judgeError(viewer: Viewer, id: string, verdict: "VERIFIED" | "DECLINED", comment: string | null) {
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can do that.");
  const report = await db.comicNoPrize.findUnique({ where: { id }, include: { run: { select: { title: true } }, issue: { select: { issueNumber: true } } } });
  if (!report) throw new ApiError(404, "That report no longer exists.");
  if (report.reporterId === viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Ask another moderator to review your own work.");
  const { count } = await db.comicNoPrize.updateMany({ where: { id, status: "SUBMITTED" }, data: { status: verdict, modComment: comment, awardedAt: verdict === "VERIFIED" ? new Date() : null } });
  if (count === 0) throw new ApiError(409, "This one was already handled. Reload to see where it stands.");
  const title = `${report.run.title}${report.issue ? ` #${report.issue.issueNumber}` : ""}`;
  if (verdict === "VERIFIED") {
    await db.comicAward.createMany({ data: [{ userId: report.reporterId, kind: "NO_PRIZE", aboutId: id, title: `No-Prize for ${title}`, href: `/registry/no-prizes#${id}` }], skipDuplicates: true });
    await award(report.reporterId, COMICS.prize, `No-Prize for ${title}`, `no-prize:${id}`);
  }
  await audit(viewer.id, { targetType: "NO_PRIZE", targetId: id, action: verdict === "VERIFIED" ? "NO_PRIZE_AWARD" : "NO_PRIZE_DECLINE", comment: comment ?? title });
  await notify(report.reporterId, verdict === "VERIFIED" ? { type: "COMIC", title: "You won a No-Prize", body: `You were right about ${title}. The envelope is empty, as it should be, but ${COMICS.prize} coins and a badge came with it.${comment ? ` ${comment}` : ""}`, href: `/registry/no-prizes#${id}` } : { type: "COMIC", title: `No No-Prize for ${title}`, body: comment ?? "The moderators think it adds up. Good eyes all the same.", href: "/registry/no-prizes" });
  queueChanged();
  return { id, status: verdict, reporterId: report.reporterId };
}

/** Five comics a month that the moderators would press into your hands. */
export async function addPick(viewer: Viewer, input: z.output<typeof pickSchema>, now = new Date()) {
  const month = monthOf(now);
  return db.$transaction(async (tx: Tx) => {
    const run = await tx.comicRun.findFirst({ where: { id: input.runId, ...onShelf(true) }, select: { title: true, ownerId: true } });
    if (!run) throw new ApiError(404, "That comic is not out.");
    if (run.ownerId === viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Let another moderator pick your own comic.");
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('comic-picks'))`;
    const picks = await tx.comicPick.findMany({ where: { month }, select: { runId: true, position: true } });
    if (picks.some((p) => p.runId === input.runId)) throw new ApiError(409, `"${run.title}" is on the newsstand already.`);
    if (picks.length >= COMICS.picksPerMonth) throw new ApiError(409, `The newsstand has room for ${COMICS.picksPerMonth} a month. Take one off first.`);
    const pick = await tx.comicPick.create({ data: { month, ...input, pickedById: viewer.id, position: Math.max(-1, ...picks.map((p) => p.position)) + 1 }, select: { id: true } });
    await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "COMIC_RUN", targetId: input.runId, action: "COMIC_PICK", comment: run.title } });
    return pick;
  });
}
export async function removePick(viewer: Viewer, id: string) {
  const pick = await db.comicPick.findUnique({ where: { id }, select: { runId: true, run: { select: { title: true } } } });
  if (!pick) throw new ApiError(404, "That one is off the newsstand already.");
  await db.comicPick.delete({ where: { id } });
  await audit(viewer.id, { targetType: "COMIC_RUN", targetId: pick.runId, action: "COMIC_UNPICK", comment: pick.run.title });
  return { id };
}
