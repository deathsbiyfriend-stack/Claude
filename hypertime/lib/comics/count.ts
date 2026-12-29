import { bareText } from "../bare-text";
import { db, type Tx } from "../db";
import { countWords, isLive, LIVE } from "./kinds";

/** Keeps what the forum knows about a comic in step with its threads: how long it is, and who appears where for the first time. */

/** What the comic is made of: every post that is up, in order, except the ones its owner left out. A fight counts through what was written, not through the dice. */
export const pagesOf = (tx: Tx | typeof db, threadId: string, leaveOut: string[] = []) =>
  tx.post.findMany({ where: { threadId, moderationStatus: "APPROVED", id: leaveOut.length > 0 ? { notIn: leaveOut } : undefined, content: { not: "" } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { content: true } });
export async function wordsIn(tx: Tx | typeof db, threadId: string, leaveOut: string[] = []) {
  return (await pagesOf(tx, threadId, leaveOut)).reduce((sum, p) => sum + countWords(bareText(p.content)), 0);
}

/** Adds an issue up again, or all of them, or none (an empty id) when only the total has changed. The run does not count as edited, so a moderator who is reading it can still decide. */
export async function recount(tx: Tx | typeof db, runId: string, issueId?: string) {
  const issues = await tx.comicIssue.findMany({ where: { runId }, select: { id: true, threadId: true, leaveOut: true, wordCount: true } });
  let wordCount = 0;
  for (const issue of issues) {
    const words = issueId === undefined || issue.id === issueId ? await wordsIn(tx, issue.threadId, issue.leaveOut) : issue.wordCount;
    if (words !== issue.wordCount) await tx.comicIssue.update({ where: { id: issue.id }, data: { wordCount: words } });
    wordCount += words;
  }
  await tx.$executeRaw`UPDATE comic_runs SET "wordCount" = ${wordCount}, "issueCount" = ${issues.length} WHERE id = ${runId}::uuid`;
  return { wordCount, issueCount: issues.length };
}

const onStage = { status: { in: [...LIVE] }, deletedAt: null };
/** Everybody who speaks in this run and has not been seen in a comic before goes into the registry, with the first issue they are in. */
export async function registerFaces(tx: Tx | typeof db, runId: string) {
  const issues = await tx.comicIssue.findMany({ where: { runId, run: onStage }, orderBy: { issueNumber: "asc" }, select: { id: true, thread: { select: { posts: { where: { moderationStatus: "APPROVED", characterId: { not: null }, character: { approved: true } }, distinct: ["characterId"], select: { characterId: true } } } } } });
  const first = new Map<string, string>();
  for (const issue of issues) for (const { characterId } of issue.thread.posts) if (!first.has(characterId!)) first.set(characterId!, issue.id);
  if (first.size === 0) return 0;
  return (await tx.comicFirstAppearance.createMany({ data: [...first].map(([characterId, issueId]) => ({ characterId, issueId })), skipDuplicates: true })).count;
}
/** The comic, or one issue of it, is off the shelves. Whoever appeared there first has their first appearance in the next oldest comic now, if there is one. */
export async function forgetFaces(tx: Tx | typeof db, where: { runId: string } | { id: string }) {
  const lost = await tx.comicFirstAppearance.findMany({ where: { issue: where }, select: { characterId: true } });
  if (lost.length === 0) return;
  await tx.comicFirstAppearance.deleteMany({ where: { issue: where } });
  const ids = lost.map((l) => l.characterId);
  const next = await tx.comicIssue.findMany({
    where: { NOT: where, run: onStage, thread: { posts: { some: { characterId: { in: ids }, moderationStatus: "APPROVED" } } } },
    orderBy: [{ publishedAt: "asc" }, { issueNumber: "asc" }],
    select: { id: true, thread: { select: { posts: { where: { characterId: { in: ids }, moderationStatus: "APPROVED" }, distinct: ["characterId"], select: { characterId: true } } } } },
  });
  const first = new Map<string, string>();
  for (const issue of next) for (const { characterId } of issue.thread.posts) if (!first.has(characterId!)) first.set(characterId!, issue.id);
  await tx.comicFirstAppearance.createMany({ data: [...first].map(([characterId, issueId]) => ({ characterId, issueId })), skipDuplicates: true });
}

/** Called whenever something in a thread changes. Most threads are not in a comic, and then this is one quick look. */
export async function threadTurned(threadId: string) {
  try {
    const issue = await db.comicIssue.findUnique({ where: { threadId }, select: { id: true, runId: true, run: { select: { status: true, deletedAt: true } } } });
    if (!issue) return;
    await recount(db, issue.runId, issue.id);
    if (isLive(issue.run.status) && !issue.run.deletedAt) await registerFaces(db, issue.runId);
  } catch (e) {
    // The post is more important than the page count.
    console.error("The comic rack:", e);
  }
}

/** The thread is about to be deleted, and takes its issue along. Says what to do once it is gone. */
export async function beforeThreadGoes(tx: Tx, threadId: string) {
  const issue = await tx.comicIssue.findUnique({ where: { threadId }, select: { id: true, issueNumber: true, runId: true, run: { select: { title: true, ownerId: true, deletedAt: true } } } });
  if (!issue) return null;
  await forgetFaces(tx, { id: issue.id });
  return {
    runId: issue.runId,
    ownerId: issue.run.ownerId,
    name: `${issue.run.title} #${issue.issueNumber}`,
    /** Only when the comic is somewhere its owner can see it. */
    tell: !issue.run.deletedAt,
    settle: async () => {
      await recount(tx, issue.runId, "");
      await registerFaces(tx, issue.runId);
    },
  };
}
