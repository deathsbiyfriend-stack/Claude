import { listBoards } from "./boards";
import { db } from "./db";
import { immunityQueue } from "./immunity";
import { byPlace } from "./teams";
import type { Prisma } from "../generated/prisma/client";

const PAGE = 50;
export const LATE_HOURS = 24;

/** What boosters have waiting, and how much of it for longer than a day. */
export async function boosterItems(now = new Date()) {
  const [sheets, pictures] = await Promise.all([
    db.character.findMany({ where: { moderationStatus: "PENDING", user: { boosterTier: { gt: 0 } } }, select: { id: true, submittedAt: true } }),
    db.cardPicture.findMany({ where: { moderationStatus: "PENDING", character: { user: { boosterTier: { gt: 0 } } } }, select: { id: true, createdAt: true } }),
  ]);
  const items = [...sheets.map((c) => ({ type: "CHARACTER", id: c.id, at: c.submittedAt })), ...pictures.map((p) => ({ type: "CARD_PICTURE", id: p.id, at: p.createdAt }))];
  return { waiting: items.length, late: items.filter((i) => now.getTime() - i.at.getTime() > LATE_HOURS * 60 * 60_000).map(({ type, id }) => ({ type, id })) };
}

export async function getQueue() {
  const [characters, posts, codex, immunities, pictures, totals] = await Promise.all([
    db.character.findMany({
      where: { moderationStatus: "PENDING" },
      // Boosters first, then whoever has waited longest. They are read sooner, never more kindly.
      orderBy: [{ user: { boosterTier: "desc" } }, { submittedAt: "asc" }],
      take: PAGE,
      include: { user: { select: { id: true, username: true, boosterTier: true } }, stats: true, abilities: { orderBy: { type: "asc" } }, memberships: { orderBy: byPlace, include: { faction: { select: { name: true } } } } },
    }),
    db.post.findMany({
      where: { moderationStatus: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: PAGE,
      include: { author: { select: { id: true, username: true } }, character: { select: { id: true, name: true, alias: true, portraitUrl: true } }, thread: { select: { id: true, title: true, category: true } } },
    }),
    db.codexEntry.findMany({
      where: { moderationStatus: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: PAGE,
      select: { id: true, title: true, category: true, summary: true, imageUrl: true, sourceUrl: true, createdAt: true, importedBy: { select: { id: true, username: true } } },
    }),
    immunityQueue(),
    db.cardPicture.findMany({
      where: { moderationStatus: "PENDING" },
      orderBy: [{ character: { user: { boosterTier: "desc" } } }, { createdAt: "asc" }],
      take: PAGE,
      select: { id: true, file: true, width: true, height: true, alt: true, createdAt: true, character: { select: { id: true, name: true, alias: true, user: { select: { id: true, username: true, boosterTier: true } } } } },
    }),
    Promise.all([
      db.character.count({ where: { moderationStatus: "PENDING" } }),
      db.post.count({ where: { moderationStatus: "PENDING" } }),
      db.codexEntry.count({ where: { moderationStatus: "PENDING" } }),
      db.cardPicture.count({ where: { moderationStatus: "PENDING" } }),
    ]),
  ]);
  // Editing a sheet clears its comment, so what was asked for last time comes from the log.
  const asked = await db.moderationAction.findMany({
    where: { targetType: "CHARACTER", action: "DENY", targetId: { in: characters.map((c) => c.id) } },
    orderBy: { createdAt: "desc" },
    distinct: ["targetId"],
    select: { targetId: true, comment: true },
  });
  const requests = new Map(asked.map((a) => [a.targetId, a.comment]));
  const boards = new Map((await listBoards()).map((b) => [b.slug, b.name]));
  return { characters: characters.map((c) => ({ ...c, lastRequest: requests.get(c.id) ?? null })), posts: posts.map((p) => ({ ...p, board: boards.get(p.thread.category) ?? p.thread.category })), codex, immunities, pictures, totals: { characters: totals[0], posts: totals[1], codex: totals[2], pictures: totals[3], immunities: immunities.length } };
}
export type Queue = Awaited<ReturnType<typeof getQueue>>;

/** The latest actions, each with the name and address of what it was done to. Deleted targets have neither. */
export async function getModerationLog(take = 60, where?: Prisma.ModerationActionWhereInput) {
  const actions = await db.moderationAction.findMany({ where, orderBy: { createdAt: "desc" }, take, include: { moderator: { select: { username: true } } } });
  const ids = (type: string) => actions.filter((a) => a.targetType === type).map((a) => a.targetId);
  const [characters, posts, threads, codex, users, pictures, discord, boosters] = await Promise.all([
    db.character.findMany({ where: { id: { in: ids("CHARACTER") } }, select: { id: true, name: true, alias: true } }),
    db.post.findMany({ where: { id: { in: ids("POST") } }, select: { id: true, author: { select: { username: true } }, thread: { select: { id: true, title: true } } } }),
    db.thread.findMany({ where: { id: { in: ids("THREAD") } }, select: { id: true, title: true } }),
    db.codexEntry.findMany({ where: { id: { in: ids("CODEX") } }, select: { id: true, title: true } }),
    db.user.findMany({ where: { id: { in: ids("USER") } }, select: { id: true, username: true } }),
    db.cardPicture.findMany({ where: { id: { in: ids("CARD_PICTURE") } }, select: { id: true, character: { select: { id: true, name: true, alias: true } } } }),
    db.discordConfig.findMany({ where: { id: { in: ids("DISCORD_CONFIG") } }, select: { id: true, key: true } }),
    db.booster.findMany({ where: { id: { in: ids("BOOSTER") } }, select: { id: true, name: true } }),
  ]);
  const targets = new Map<string, { title: string; href: string }>([
    ...characters.map((c) => [c.id, { title: c.alias || c.name, href: `/characters/${c.id}` }] as const),
    ...posts.map((p) => [p.id, { title: `${p.author.username} in “${p.thread.title}”`, href: `/threads/${p.thread.id}#post-${p.id}` }] as const),
    ...threads.map((t) => [t.id, { title: t.title, href: `/threads/${t.id}` }] as const),
    ...codex.map((c) => [c.id, { title: c.title, href: `/codex/${c.id}` }] as const),
    ...users.map((u) => [u.id, { title: u.username, href: `/u/${u.username}` }] as const),
    ...pictures.map((p) => [p.id, { title: `a card picture for ${p.character.alias || p.character.name}`, href: `/characters/${p.character.id}` }] as const),
    ...boosters.map((b) => [b.id, { title: `${b.name} on Discord`, href: "/admin?tab=boosters" }] as const),
    ...discord.map((d) => {
      const [what, , slug] = d.key.split(":");
      return [d.id, slug ? { title: `${what} for ${slug}`, href: `/factions/${slug}` } : { title: d.key, href: "/admin?tab=discord" }] as const;
    }),
  ]);
  return actions.map((a) => ({ id: a.id, action: a.action, targetType: a.targetType, comment: a.comment, createdAt: a.createdAt, moderator: a.moderator.username, target: targets.get(a.targetId) ?? null }));
}
export type LogEntry = Awaited<ReturnType<typeof getModerationLog>>[number];
