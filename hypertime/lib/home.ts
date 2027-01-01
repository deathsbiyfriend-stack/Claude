import { listBoards } from "./boards";
import { db } from "./db";
import { bossTasks } from "./nemesis/read";
import { skirmishTasks } from "./skirmish/read";
import { visibleThreads } from "./forum";
import { yourTurns } from "./threads/tracker";
import type { Viewer } from "./roles";
import { eventLink } from "./timeline/tell";

/** Thread counts and the latest activity for each board, as this viewer may see them. */
export async function boardOverview(viewer: Viewer | null) {
  const where = visibleThreads(viewer);
  const [boards, counts, latest] = await Promise.all([
    listBoards(),
    db.thread.groupBy({ by: ["category"], where, _count: { _all: true } }),
    db.thread.findMany({ where, distinct: ["category"], orderBy: { lastPostAt: "desc" }, select: { id: true, title: true, category: true, lastPostAt: true } }),
  ]);
  return boards.map((board) => ({
    ...board,
    threads: counts.find((c) => c.category === board.slug)?._count._all ?? 0,
    latest: latest.find((t) => t.category === board.slug) ?? null,
  }));
}
export type BoardSummary = Awaited<ReturnType<typeof boardOverview>>[number];

/** What the admins have posted lately. Dropped characters have their own list. */
export const latestNews = (take = 3) => db.announcement.findMany({ where: { dropped: null }, orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], take, include: { author: { select: { username: true } } } });

export async function latestPosts(take = 6) {
  return db.post.findMany({
    where: { moderationStatus: "APPROVED", thread: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } } },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      createdAt: true,
      kind: true,
      isOpening: true,
      author: { select: { username: true, avatarUrl: true } },
      character: { select: { name: true, alias: true, portraitUrl: true } },
      characterGone: true,
      thread: { select: { id: true, title: true } },
    },
  });
}

/** What is waiting on this player: fights, challenges, work a moderator sent back, and threads somebody has written in since. */
export async function deskFor(viewer: Viewer) {
  // Somebody can play one of the forum's NPCs in a fight, so it is about whose move it is, and not whose character.
  const mine = { OR: [{ playedById: viewer.id }, { character: { userId: viewer.id } }] };
  const [encounters, characters, denied, events, bosses, skirmishes, turns] = await Promise.all([
    db.encounter.findMany({
      where: { kind: "DUEL", status: { in: ["ACTIVE", "CHALLENGED"] }, combatants: { some: mine } },
      orderBy: { updatedAt: "desc" },
      select: { id: true, status: true, turnCharacterId: true, thread: { select: { id: true, title: true } }, combatants: { select: { challenger: true, characterId: true, playedById: true, character: { select: { name: true, alias: true, userId: true } } } } },
    }),
    db.character.findMany({
      where: { userId: viewer.id, droppedAt: null, isSystemNpc: false },
      orderBy: [{ approved: "desc" }, { stats: { total: "desc" } }],
      select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true, moderationStatus: true, modComment: true, stats: true, cosmetics: { select: { type: true, item: { select: { design: true } } } } },
    }),
    db.post.findMany({ where: { authorId: viewer.id, moderationStatus: "DENIED" }, orderBy: { updatedAt: "desc" }, take: 5, select: { id: true, modComment: true, thread: { select: { id: true, title: true } } } }),
    db.timelineEvent.findMany({ where: { authorId: viewer.id, moderationStatus: "DENIED" }, orderBy: { updatedAt: "desc" }, take: 5, select: { id: true, title: true, modComment: true } }),
    bossTasks(viewer),
    skirmishTasks(viewer),
    yourTurns(viewer),
  ]);

  const tasks: { key: string; href: string; title: string; detail: string | null; tone: "fight" | "fix" }[] = [];
  for (const e of encounters) {
    const mine = e.combatants.filter((c) => (c.playedById ?? c.character.userId) === viewer.id);
    const me = e.status === "ACTIVE" ? mine.find((c) => c.characterId === e.turnCharacterId) : mine.length === 1 ? mine[0] : null;
    const them = e.combatants.find((c) => c !== me);
    if (!me || !them) continue;
    const other = them.character.alias || them.character.name;
    const own = me.character.alias || me.character.name;
    const href = `/threads/${e.thread.id}#fight`;
    if (e.status === "CHALLENGED" && !me.challenger) tasks.push({ key: e.id, href, title: `${other} challenged ${own}`, detail: e.thread.title, tone: "fight" });
    if (e.status === "ACTIVE") tasks.push({ key: e.id, href, title: `Your turn: ${own} against ${other}`, detail: e.thread.title, tone: "fight" });
  }
  tasks.push(...bosses, ...skirmishes);
  for (const c of characters) if (c.moderationStatus === "DENIED") tasks.push({ key: c.id, href: `/characters/${c.id}/edit`, title: `${c.name} needs changes`, detail: c.modComment, tone: "fix" });
  for (const p of denied) tasks.push({ key: p.id, href: `/threads/${p.thread.id}#post-${p.id}`, title: `Post needs changes: ${p.thread.title}`, detail: p.modComment, tone: "fix" });

  for (const e of events) tasks.push({ key: e.id, href: eventLink(e.id), title: `Event needs changes: ${e.title}`, detail: e.modComment, tone: "fix" });

  // A fight that waits for them is in the list already, and one thread is one row, however many of their characters are in it.
  const scenes = [...new Map(turns.scenes.filter((s) => !tasks.some((t) => t.tone === "fight" && t.href.startsWith(`/threads/${s.threadId}#`))).map((s) => [s.threadId, s])).values()];

  // Their NPCs have a page of their own.
  const played = characters.filter((c) => !c.isNpc);
  return { tasks, scenes: scenes.slice(0, 4), turns: turns.total, characters: played, npcs: characters.length - played.length, waiting: characters.filter((c) => c.moderationStatus === "PENDING").length };
}
