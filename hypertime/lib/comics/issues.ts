import type { z } from "zod";
import { ApiError } from "../api";
import { getBoard } from "../boards";
import { db, type Tx } from "../db";
import { visibleThreads } from "../forum";
import { audit } from "../moderation";
import { notify, threadChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import { isMine, requireMine, requireMyIssue } from "./access";
import { forgetFaces, recount, registerFaces, wordsIn } from "./count";
import { isLive, issueName, wordLimit, type RunStatus, type RunType } from "./kinds";
import { printLater } from "./print";
import type { issuePatchSchema, issueSchema } from "./schemas";

/** Threads become issues here. One thread is one issue of one comic. */
type Run = { id: string; title: string; type: RunType; status: RunStatus; ownerId: string };
type Tell = () => Promise<unknown>;
export const MOST_ISSUES = 200;
export const readHref = (runId: string, number: number) => `/comics/runs/${runId}/read?issue=${number}`;

/** Threads this person can turn into an issue: the ones they wrote in. A moderator can use any. */
export const mayAdapt = (viewer: Viewer): Prisma.ThreadWhereInput => ({ AND: [visibleThreads(viewer), isMod(viewer) ? {} : { OR: [{ authorId: viewer.id }, { posts: { some: { authorId: viewer.id, moderationStatus: "APPROVED" } } }] }] });

async function addThread(tx: Tx, viewer: Viewer, run: Run, input: z.output<typeof issueSchema>): Promise<Tell[]> {
  // Two at once take turns, so that they never get the same number.
  await tx.$queryRaw`SELECT 1 FROM comic_runs WHERE id = ${run.id}::uuid FOR UPDATE`;
  const thread = await tx.thread.findFirst({ where: { id: input.threadId, ...visibleThreads(viewer) }, select: { id: true, title: true, category: true, authorId: true, comicIssue: { select: { id: true, issueNumber: true, runId: true, run: { select: { title: true, deletedAt: true } } } }, posts: { where: { moderationStatus: "APPROVED", characterId: { not: null } }, distinct: ["authorId"], orderBy: { createdAt: "asc" }, select: { authorId: true } } } });
  if (!thread) throw new ApiError(404, "That thread does not exist.");
  const taken = thread.comicIssue;
  if (taken && (taken.runId === run.id || !taken.run.deletedAt)) throw new ApiError(409, taken.runId === run.id ? `"${thread.title}" is already issue #${taken.issueNumber}.` : `"${thread.title}" is already ${issueName(taken.run.title, taken.issueNumber)}. A thread can be in one comic.`);
  if (!(await getBoard(thread.category))?.inCharacter) throw new ApiError(422, `"${thread.title}" is not a story, so it cannot be an issue.`);
  if (!(await tx.thread.count({ where: { id: thread.id, ...mayAdapt(viewer) } }))) throw new ApiError(403, "You can only use threads that you wrote in.");
  // The comic it was in was deleted, so it is free.
  if (taken) await tx.comicIssue.delete({ where: { id: taken.id } });

  const issues = await tx.comicIssue.findMany({ where: { runId: run.id }, select: { issueNumber: true } });
  if (run.type === "ONE_SHOT" && issues.length > 0) throw new ApiError(409, "A one-shot has one issue. Make it another kind of comic first.");
  if (issues.length >= MOST_ISSUES) throw new ApiError(409, `A comic holds at most ${MOST_ISSUES} issues.`);
  const issueNumber = input.issueNumber ?? Math.max(0, ...issues.map((i) => i.issueNumber)) + 1;
  if (issues.some((i) => i.issueNumber === issueNumber)) throw new ApiError(409, `There is an issue #${issueNumber} already.`, { issueNumber: "Choose another number." });
  const words = await wordsIn(tx, thread.id);
  const most = wordLimit(run.type);
  if (words > most) throw new ApiError(422, `"${thread.title}" has ${words.toLocaleString("en-US")} words, and an issue holds ${most.toLocaleString("en-US")}.${run.type === "ANNUAL" ? "" : " An annual holds twice as much."}`);
  if (input.coverId && !(await tx.comicCover.count({ where: { id: input.coverId, ownerId: run.ownerId } }))) throw new ApiError(422, "That cover is not one of yours.");

  const live = isLive(run.status);
  await tx.comicIssue.create({ data: { runId: run.id, threadId: thread.id, issueNumber, title: input.title, nextIssueTeaser: input.nextIssueTeaser, coverId: input.coverId, wordCount: words, publishedAt: live ? new Date() : null } });
  // Everybody who wrote in it is a writer of it.
  const last = await tx.comicCredit.aggregate({ where: { runId: run.id }, _max: { position: true } });
  await tx.comicCredit.createMany({ data: thread.posts.map((p, i) => ({ runId: run.id, userId: p.authorId, role: "WRITER", position: (last._max.position ?? 0) + 1 + i })), skipDuplicates: true });
  await recount(tx, run.id, "");
  if (live) {
    await registerFaces(tx, run.id);
    await tx.comicRun.update({ where: { id: run.id }, data: { newestAt: new Date() } });
  }

  const name = issueName(run.title, issueNumber);
  const told = new Set([viewer.id]);
  const tell: Tell[] = [async () => threadChanged(thread.id)];
  if (!told.has(thread.authorId)) {
    told.add(thread.authorId);
    tell.push(() => notify(thread.authorId, { type: "COMIC", title: `Your thread is ${name}`, body: `${viewer.username} put "${thread.title}" in a comic, and you are credited. If you would rather not, you can take it out again from the thread.`, href: `/threads/${thread.id}` }));
  }
  if (live) tell.push(() => tellReaders(run.id, name, readHref(run.id, issueNumber), told));
  return tell;
}

/** A new issue is out: everybody who pulls this comic hears about it, on the forum and on Discord. */
async function tellReaders(runId: string, name: string, href: string, except: Set<string>) {
  const readers = await db.comicSubscription.findMany({ where: { runId, userId: { notIn: [...except] } }, select: { userId: true } });
  for (const { userId } of readers) await notify(userId, { type: "COMIC", title: `${name} is out`, body: "A comic on your pull list has a new issue.", href });
}

export async function addThreads(tx: Tx, viewer: Viewer, run: Run, threadIds: string[]) {
  const tell: Tell[] = [];
  for (const threadId of threadIds) tell.push(...(await addThread(tx, viewer, run, { threadId, title: null, nextIssueTeaser: null, coverId: null })));
  return tell;
}
export async function addIssue(viewer: Viewer, runId: string, input: z.output<typeof issueSchema>) {
  const tell = await db.$transaction(async (tx) => addThread(tx, viewer, await requireMine(tx, viewer, runId), input));
  for (const t of tell) await t();
  printLater({ runId });
  return db.comicIssue.findUniqueOrThrow({ where: { threadId: input.threadId }, select: { id: true, issueNumber: true } });
}

export async function updateIssue(viewer: Viewer, id: string, input: z.output<typeof issuePatchSchema>) {
  return db.$transaction(async (tx) => {
    const { issue, run } = await requireMyIssue(tx, viewer, id);
    if (input.coverId && !(await tx.comicCover.count({ where: { id: input.coverId, ownerId: run.ownerId } }))) throw new ApiError(422, "That cover is not one of yours.");
    if (input.issueNumber !== undefined && input.issueNumber !== issue.issueNumber && (await tx.comicIssue.count({ where: { runId: run.id, issueNumber: input.issueNumber } }))) throw new ApiError(409, `There is an issue #${input.issueNumber} already.`, { issueNumber: "Choose another number." });
    const { leaveOut, ...fields } = input;
    if (leaveOut) {
      // The first post stays: without it there is no issue.
      const known = await tx.post.findMany({ where: { id: { in: leaveOut }, threadId: issue.threadId, isOpening: false }, select: { id: true } });
      await tx.comicIssue.update({ where: { id }, data: { leaveOut: known.map((p) => p.id) } });
    }
    await tx.comicIssue.update({ where: { id }, data: fields });
    if (leaveOut) await recount(tx, run.id, id);
    return { id };
  });
}

/** Puts the issues in a new order. The numbers stay the same ones, so a run that starts at #0 still does. */
export async function orderIssues(viewer: Viewer, runId: string, ids: string[]) {
  await db.$transaction(async (tx) => {
    await requireMine(tx, viewer, runId);
    await tx.$queryRaw`SELECT 1 FROM comic_runs WHERE id = ${runId}::uuid FOR UPDATE`;
    const issues = await tx.comicIssue.findMany({ where: { runId }, orderBy: { issueNumber: "asc" }, select: { id: true, issueNumber: true } });
    if (new Set(ids).size !== issues.length || issues.some((i) => !ids.includes(i.id))) throw new ApiError(409, "The issues have changed in the meantime. Reload and try again.");
    const numbers = issues.map((i) => i.issueNumber);
    // Out of the way first, because no two may share a number for even a moment.
    for (const [i, id] of ids.entries()) await tx.comicIssue.update({ where: { id }, data: { issueNumber: -1 - i } });
    for (const [i, id] of ids.entries()) await tx.comicIssue.update({ where: { id }, data: { issueNumber: numbers[i] } });
  });
  return { ids };
}

/** Takes a thread out of its comic. Its owner can, whoever started the thread can, and so can a moderator. */
export async function removeIssue(viewer: Viewer, id: string) {
  const issue = await db.comicIssue.findUnique({ where: { id }, select: { id: true, issueNumber: true, runId: true, thread: { select: { id: true, title: true, authorId: true } }, run: { select: { title: true, ownerId: true, status: true } } } });
  if (!issue) throw new ApiError(404, "That issue is already gone.");
  const { run, thread } = issue;
  if (!isMine(run, viewer) && thread.authorId !== viewer.id && !isMod(viewer)) throw new ApiError(403, "Only the owner of the comic and whoever started the thread can take it out.");
  await db.$transaction(async (tx) => {
    await forgetFaces(tx, { id });
    await tx.comicIssue.delete({ where: { id } });
    // Somebody may speak in a later issue of the same comic.
    await registerFaces(tx, issue.runId);
    await recount(tx, issue.runId, "");
  });
  const name = issueName(run.title, issue.issueNumber);
  if (run.ownerId !== viewer.id) {
    const byAuthor = thread.authorId === viewer.id;
    if (!byAuthor) await audit(viewer.id, { targetType: "COMIC_RUN", targetId: issue.runId, action: "COMIC_ISSUE_REMOVE", comment: `${name}: ${thread.title}` });
    await notify(run.ownerId, { type: "COMIC", title: `${name} was taken out`, body: byAuthor ? `${viewer.username} started "${thread.title}" and took it out of your comic.` : `A moderator took "${thread.title}" out of your comic.`, href: `/comics/runs/${issue.runId}/edit` });
  }
  threadChanged(thread.id);
  return { id };
}
