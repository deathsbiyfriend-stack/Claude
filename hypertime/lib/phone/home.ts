import { z } from "zod";
import { db } from "../db";
import { visibleThreads } from "../forum";
import type { Me } from "./accounts";
import { listChats } from "./chats";
import { heartbeat, listPosts, PUBLIC_POSTS } from "./pulse";

/** What the first screen shows: the last headline, whoever wrote, and how busy Pulse is. */
export async function homeScreen(me: Me) {
  const [news, chats, beat, { newsClearedAt }] = await Promise.all([
    listPosts(me, { author: { characterId: null } }, null, 1), listChats(me), heartbeat(),
    db.phoneAccount.findUniqueOrThrow({ where: { id: me.id }, select: { newsClearedAt: true } }),
  ]);
  const today = await db.pulsePost.count({ where: { ...PUBLIC_POSTS, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) } } });
  const headline = news.posts[0] ?? null;
  // The two latest, and then without what was swiped away: an older chat does not move up into the empty place.
  return { headline, news: !newsClearedAt || (headline !== null && new Date(headline.at) > newsClearedAt), chats: chats.slice(0, 2).filter((c) => !c.cleared), beat, pulse: today };
}

const seen = z.iso.datetime();
export const clearSchema = z.object({ /** When the headline on the card was written, or null if there was none. */ news: seen.nullish(), chats: z.array(z.object({ id: z.uuid(), at: seen })).max(2).default([]) });
/** Swipes cards off the home screen. Each says how new it was, so that something that came in meanwhile stays. Nothing is read or deleted by this. */
export async function clearHome(me: Me, { news, chats }: z.infer<typeof clearSchema>) {
  const now = new Date();
  const until = (at: string) => (new Date(at) < now ? new Date(at) : now);
  await Promise.all([
    news !== undefined && db.phoneAccount.update({ where: { id: me.id }, data: { newsClearedAt: news ? until(news) : now } }),
    ...chats.map((c) => db.phoneDMThreadParticipant.updateMany({ where: { threadId: c.id, accountId: me.id, leftAt: null }, data: { clearedAt: until(c.at) } })),
  ]);
}

/** What a post can point to: threads this character wrote in, and events on the Time Stream that are theirs. Or one thing by its id. */
export async function attachable(me: Me, one: { threadId?: string | null; eventId?: string | null }) {
  const mine = me.characterId ? { posts: { some: { characterId: me.characterId } } } : {};
  const [threads, events] = await Promise.all([
    one.eventId ? [] : db.thread.findMany({ where: { AND: [visibleThreads(null), one.threadId ? { id: one.threadId } : mine] }, orderBy: { lastPostAt: "desc" }, take: 20, select: { id: true, title: true } }),
    one.threadId ? [] : db.timelineEvent.findMany({ where: { moderationStatus: "APPROVED", ...(one.eventId ? { id: one.eventId } : { OR: [{ authorId: me.userId }, ...(me.characterId ? [{ characterIds: { has: me.characterId } }] : [])] }) }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, title: true, era: { select: { name: true } } } }),
  ]);
  return { threads, events: events.map((e) => ({ id: e.id, title: e.title, era: e.era.name })) };
}

/** The number on somebody's card, and the way to write to them. Null for a character who is not in play. */
export async function phoneOf(characterId: string) {
  const phone = await db.phoneAccount.findUnique({ where: { characterId }, select: { handle: true, closedAt: true, isVerified: true } });
  return phone && !phone.closedAt ? { handle: phone.handle, verified: phone.isVerified } : null;
}
/** How often characters brought a thread up on Pulse. The news desks do not count: they mention every one of them. */
export const talkOf = (threadId: string) => db.pulsePost.count({ where: { AND: [PUBLIC_POSTS, { threadId, author: { characterId: { not: null } } }] } });
