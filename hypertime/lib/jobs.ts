import { db } from "./db";
import { notify, notifyMods, queueChanged, threadChanged } from "./notify";

const DAY = 24 * 60 * 60_000;
export const QUIET_THREAD_DAYS = 7;
export const STALE_REVIEW_HOURS = 48;

/** Locks threads nobody has answered in a week. Pinned threads, and threads with a reply in review, stay open. */
export async function lockQuietThreads(now = new Date()) {
  const threads = await db.thread.findMany({
    where: {
      locked: false,
      pinned: false,
      lastPostAt: { lt: new Date(now.getTime() - QUIET_THREAD_DAYS * DAY) },
      posts: { none: { isOpening: false, moderationStatus: { not: "DENIED" } } },
      AND: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } },
    },
    select: { id: true, title: true, authorId: true },
  });
  for (const thread of threads) {
    await db.thread.update({ where: { id: thread.id }, data: { locked: true } });
    await notify(thread.authorId, {
      type: "THREAD",
      title: "Your thread was locked",
      body: `"${thread.title}" had no replies for ${QUIET_THREAD_DAYS} days. Ask a moderator if you want it reopened.`,
      href: `/threads/${thread.id}`,
    });
    threadChanged(thread.id);
  }
  return threads.length;
}

/** Tells moderators, once per post, about anything that has waited two days for review. */
export async function flagStaleReviews(now = new Date()) {
  const where = { moderationStatus: "PENDING" as const, staleNotifiedAt: null, updatedAt: { lt: new Date(now.getTime() - STALE_REVIEW_HOURS * 60 * 60_000) } };
  const posts = await db.post.findMany({ where, select: { id: true } });
  if (posts.length === 0) return 0;
  await db.post.updateMany({ where: { id: { in: posts.map((p) => p.id) } }, data: { staleNotifiedAt: now } });
  await notifyMods({
    type: "QUEUE",
    title: posts.length === 1 ? "A post has waited two days for review" : `${posts.length} posts have waited two days for review`,
    href: "/moderation?tab=posts",
  });
  queueChanged();
  return posts.length;
}

export async function runJobs() {
  await db.accountToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const [locked, flagged] = [await lockQuietThreads(), await flagStaleReviews()];
  if (locked || flagged) console.log(`Jobs: locked ${locked} quiet threads, flagged ${flagged} overdue posts.`);
  return { locked, flagged };
}
