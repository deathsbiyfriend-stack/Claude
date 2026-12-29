import { db } from "../db";
import type { Viewer } from "../roles";
import { isAdult, isMine, onShelf, readable } from "./access";
import { readHref } from "./issues";
import { isLive, monthBefore, monthOf } from "./kinds";
import { lastWinner, someRuns, threadToAdapt } from "./read";

/** What the rest of the forum shows of the comic rack: a line on a thread, a shelf on a profile, a corner of the front page. */

/** The issue that a thread is told in, or whether this player could make one of it. */
export async function comicOfThread(viewer: Viewer | null, thread: { id: string }) {
  const issue = await db.comicIssue.findFirst({ where: { threadId: thread.id, run: { deletedAt: null } }, select: { issueNumber: true, run: { select: { id: true, title: true, ownerId: true, status: true, codeRating: true } } } });
  if (!issue) return { issue: null, offer: !!viewer && (await threadToAdapt(viewer, thread.id)) !== null };
  const { run } = issue;
  const mine = isMine(run, viewer);
  const out = isLive(run.status) && (run.codeRating !== "ADULTS_ONLY" || (await isAdult(viewer)));
  return { offer: false, issue: mine || out ? { runId: run.id, title: run.title, number: issue.issueNumber, read: readHref(run.id, issue.issueNumber), draft: !isLive(run.status) } : null };
}
export type ThreadComic = Awaited<ReturnType<typeof comicOfThread>>;

/** The comic that an event on the Time Stream stands for, or that tells the thread it links to. */
export async function comicOfEvent(viewer: Pick<Viewer, "id"> | null, event: { runId: string | null; threadId: string | null }) {
  if (!event.runId && !event.threadId) return null;
  const shelf = onShelf(await isAdult(viewer));
  const run = event.runId && (await db.comicRun.findFirst({ where: { id: event.runId, ...shelf }, select: { id: true, title: true } }));
  if (run) return { title: run.title, href: `/comics/runs/${run.id}` };
  const issue = event.threadId && (await db.comicIssue.findFirst({ where: { threadId: event.threadId, ...readable, run: shelf }, select: { issueNumber: true, run: { select: { id: true, title: true } } } }));
  return issue ? { title: `${issue.run.title} #${issue.issueNumber}`, href: readHref(issue.run.id, issue.issueNumber) } : null;
}

/** For a profile: the comics somebody makes, and what they won. */
export async function comicsOf(userId: string, viewer: Viewer | null) {
  const [runs, awards] = await Promise.all([
    someRuns(viewer, { OR: [{ ownerId: userId }, { credits: { some: { userId } } }] }, 8),
    db.comicAward.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 24, select: { id: true, kind: true, title: true, href: true, createdAt: true } }),
  ]);
  return { runs, awards };
}
export type Award = Awaited<ReturnType<typeof comicsOf>>["awards"][number];

/** The corner of the front page: the cover that won last month, for as long as this month lasts, and what is new. */
export async function comicsForHome(viewer: Viewer | null, now = new Date()) {
  const [winner, fresh] = await Promise.all([lastWinner("COVER", viewer), someRuns(viewer, {}, 4)]);
  const featured = winner?.cover && winner.runId && winner.month === monthBefore(monthOf(now)) ? winner : null;
  return { winner: featured, fresh: fresh.filter((r) => r.id !== featured?.runId).slice(0, 3) };
}
