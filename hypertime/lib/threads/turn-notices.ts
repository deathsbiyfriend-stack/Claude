import { db } from "../db";
import { notify } from "../notify";
import { readSettings } from "../settings";
import { playerOf, STILL_IN, WHOSE } from "./parts";
import { inWords } from "./turns";

/**
 * Tells the others in a scene that it is their turn: once, with the first post after they last wrote, and not for every
 * post that follows. Fights tell people themselves, so a turn in one is not counted here. `told` already know about it.
 */
export async function tellWhoseTurn(post: { id: string; threadId: string; createdAt: Date; authorId: string }, who: string, told: Set<string>) {
  const cast = await db.threadParticipant.findMany({ where: { threadId: post.threadId, ...STILL_IN, lastPostAt: { lt: post.createdAt }, thread: { locked: false } }, select: { ...WHOSE, thread: { select: { title: true } } } });
  const waiting = cast.filter((p) => !told.has(playerOf(p)));
  if (waiting.length === 0) return;
  const since = waiting.reduce((a, p) => (p.lastPostAt < a ? p.lastPostAt : a), post.createdAt);
  const before = await db.post.findMany({ where: { threadId: post.threadId, id: { not: post.id }, kind: "STORY", moderationStatus: "APPROVED", characterId: { not: null }, createdAt: { gt: since, lte: post.createdAt } }, select: { id: true, authorId: true, createdAt: true } });
  const fresh = waiting.filter((p) => !before.some((b) => b.authorId !== playerOf(p) && b.createdAt > p.lastPostAt && (b.createdAt < post.createdAt || b.id < post.id)));
  const people = Map.groupBy(fresh, playerOf);
  if (people.size === 0) return;
  const users = await db.user.findMany({ where: { id: { in: [...people.keys()] } }, select: { id: true, settings: true } });
  for (const user of users) {
    if (!readSettings(user.settings).notifications.turns) continue;
    told.add(user.id);
    const names = people.get(user.id)!.map((p) => p.character.alias || p.character.name);
    await notify(user.id, { type: "REPLY", title: `Your turn, ${inWords(names)}`, body: `${who} wrote in "${cast[0].thread.title}".`, href: `/threads/${post.threadId}#post-${post.id}` });
  }
}
