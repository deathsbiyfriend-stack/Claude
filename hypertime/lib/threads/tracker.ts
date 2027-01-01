import { Prisma } from "../../generated/prisma/client";
import { listBoards } from "../boards";
import { db } from "../db";
import { visibleThreads } from "../forum";
import type { Viewer } from "../roles";
import { partsOf, playerOf } from "./parts";
import { mayNudge, others, turnOf, TURNS, type Turn } from "./turns";

/**
 * Who is in which thread, and whose turn it is. The rows come from the database itself (see the thread_tracker migration),
 * so this only ever reads them.
 */
const PLAYER = Prisma.sql`CASE WHEN c."isSystemNpc" THEN p."lastById" ELSE c."userId" END`;
type Fresh = { threadId: string; characterId: string; count: number; /** The first of them. */ firstId: string };
/** What others have written in character since each of these characters last did. Those with nothing new are not in here. */
async function newPosts(where: { userId?: string; threadId?: string; characterId?: string }) {
  const rows = await db.$queryRaw<Fresh[]>`
    SELECT p."threadId", p."characterId", count(*)::int AS count, (array_agg(x.id ORDER BY x."createdAt", x.id))[1] AS "firstId"
    FROM thread_participants p
    JOIN characters c ON c.id = p."characterId" AND c."droppedAt" IS NULL
    JOIN threads t ON t.id = p."threadId" AND NOT t.locked
    JOIN posts x ON x."threadId" = p."threadId" AND x."createdAt" > p."lastPostAt" AND x."characterId" IS NOT NULL AND x."moderationStatus" = 'APPROVED' AND x."authorId" <> ${PLAYER}
    WHERE p."leftAt" IS NULL
      ${where.userId ? Prisma.sql`AND (c."userId" = ${where.userId}::uuid OR c."isSystemNpc") AND ${PLAYER} = ${where.userId}::uuid` : Prisma.empty}
      ${where.threadId ? Prisma.sql`AND p."threadId" = ${where.threadId}::uuid` : Prisma.empty}
      ${where.characterId ? Prisma.sql`AND p."characterId" = ${where.characterId}::uuid` : Prisma.empty}
    GROUP BY 1, 2`;
  return new Map(rows.map((r) => [`${r.threadId}:${r.characterId}`, r]));
}

const face = { id: true, name: true, alias: true, portraitUrl: true, isNpc: true, isSystemNpc: true, userId: true, droppedAt: true } satisfies Prisma.CharacterSelect;
const inCast = { characterId: true, joinedAt: true, lastPostAt: true, lastById: true, posts: true, leftAt: true, nudgedAt: true, character: { select: face } } satisfies Prisma.ThreadParticipantSelect;
type CastRow = Prisma.ThreadParticipantGetPayload<{ select: typeof inCast }>;
const callName = (c: { name: string; alias: string | null }) => c.alias || c.name;
const role = (p: CastRow) => ({ row: p, playerId: playerOf(p), out: p.leftAt !== null || p.character.droppedAt !== null });

const sceneSelect = {
  ...inCast,
  threadId: true,
  thread: {
    select: {
      id: true, title: true, category: true, authorId: true, locked: true, lockedAt: true, lockedHow: true, ending: true, lastPostAt: true,
      cast: { select: inCast, orderBy: { joinedAt: "asc" } },
      encounters: { where: { status: "ACTIVE" }, take: 1, select: { kind: true } },
    },
  },
} satisfies Prisma.ThreadParticipantSelect;
type SceneRow = Prisma.ThreadParticipantGetPayload<{ select: typeof sceneSelect }>;

/** One character in one thread, with everything a row of the tracker shows. */
function present(p: SceneRow, fresh: Awaited<ReturnType<typeof newPosts>>, boards: Map<string, string>) {
  const { thread } = p;
  const cast = thread.cast.map(role);
  const me = role(p);
  const found = fresh.get(`${p.threadId}:${p.characterId}`);
  const status = turnOf(me, cast, found?.count ?? 0, thread.locked);
  // Somebody who has left since can still be the one who wrote last.
  const newest = thread.cast.reduce((a, b) => (b.lastPostAt > a.lastPostAt ? b : a), p as CastRow);
  const up = status === "waiting_on" ? others(me, cast) : [];
  return {
    threadId: thread.id,
    title: thread.title,
    board: boards.get(thread.category) ?? thread.category,
    characterId: p.characterId,
    status,
    newPosts: found?.count ?? 0,
    firstNew: found?.firstId ?? null,
    waitingOn: up.map(({ row }) => ({ characterId: row.characterId, name: callName(row.character) })),
    cast: cast.filter((r) => !r.out).map(({ row }) => ({ characterId: row.characterId, name: callName(row.character), portraitUrl: row.character.portraitUrl })),
    last: { characterId: newest.characterId, name: callName(newest.character), mine: playerOf(newest) === me.playerId, at: newest.lastPostAt },
    /** A fight is going on, and it has a turn order of its own. */
    fight: thread.encounters[0]?.kind ?? null,
    ending: thread.ending,
    lockedAt: thread.lockedAt,
    started: thread.authorId === me.playerId,
    mayNudge: status === "waiting_on" && mayNudge(p),
  };
}
export type Scene = ReturnType<typeof present>;

const MOST_OPEN = 300;
const MOST_LOCKED = 40;
const boardNames = async () => new Map((await listBoards()).map((b) => [b.slug, b.name]));
const newestFirst = (a: Scene, b: Scene) => b.last.at.getTime() - a.last.at.getTime();

/** Every thread this player has a character in, with whose turn it is. */
export async function tracker(viewer: Viewer, filter: { characterId?: string; status?: Turn } = {}) {
  const mine = { ...partsOf(viewer.id), leftAt: null, characterId: filter.characterId } satisfies Prisma.ThreadParticipantWhereInput;
  const seen = visibleThreads(viewer);
  const [fresh, boards, characters, open, closed, closedOf] = await Promise.all([
    newPosts({ userId: viewer.id, characterId: filter.characterId }),
    boardNames(),
    db.character.findMany({ where: { userId: viewer.id, isSystemNpc: false, droppedAt: null, id: filter.characterId }, orderBy: [{ isNpc: "asc" }, { approved: "desc" }, { name: "asc" }], select: { ...face, approved: true } }),
    db.threadParticipant.findMany({ where: { ...mine, thread: { AND: [seen, { locked: false }] } }, orderBy: { thread: { lastPostAt: "desc" } }, take: MOST_OPEN, select: sceneSelect }),
    !filter.status || filter.status === "locked" ? db.threadParticipant.findMany({ where: { ...mine, thread: { AND: [seen, { locked: true }] } }, orderBy: [{ thread: { lockedAt: { sort: "desc", nulls: "last" } } }, { lastPostAt: "desc" }], take: MOST_LOCKED, select: sceneSelect }) : [],
    db.threadParticipant.groupBy({ by: ["characterId"], where: { ...mine, thread: { AND: [seen, { locked: true }] } }, _count: true }),
  ]);
  const scenes = [...open.map((p) => present(p, fresh, boards)).sort(newestFirst), ...closed.map((p) => present(p, fresh, boards))];

  // The forum's NPCs are in here for as long as this player is the one writing them, and somebody's own NPCs once they are in a story.
  const borrowed = [...new Map([...open, ...closed].filter((p) => p.character.isSystemNpc).map((p) => [p.characterId, p.character])).values()];
  const people = [...characters.filter((c) => c.approved || scenes.some((s) => s.characterId === c.id)), ...borrowed].map((c) => {
    const of = (status: Turn) => scenes.filter((s) => s.characterId === c.id && s.status === status).length;
    return { characterId: c.id, name: callName(c), portraitUrl: c.portraitUrl, isNpc: c.isNpc, needsResponse: of("needs_response"), waitingOn: of("waiting_on"), caughtUp: of("caught_up"), locked: closedOf.find((x) => x.characterId === c.id)?._count ?? 0 };
  });
  return {
    characters: people.filter((c) => !c.isNpc || c.needsResponse + c.waitingOn + c.caughtUp + c.locked > 0),
    threads: filter.status ? scenes.filter((s) => s.status === filter.status) : scenes,
    /** Threads, and not characters: two of somebody's characters in one scene are still one thread to answer. */
    totals: Object.fromEntries(TURNS.map((t) => [t, new Set(scenes.filter((s) => s.status === t).map((s) => s.threadId)).size])) as Record<Turn, number>,
  };
}
export type Tracker = Awaited<ReturnType<typeof tracker>>;

/** The threads it is this player's turn in, longest wait last. For the home page and Skeets. */
export async function yourTurns(viewer: Viewer, take?: number) {
  const fresh = await newPosts({ userId: viewer.id });
  if (fresh.size === 0) return { scenes: [], total: 0 };
  const [boards, rows] = await Promise.all([
    boardNames(),
    db.threadParticipant.findMany({ where: { OR: [...fresh.values()].map(({ threadId, characterId }) => ({ threadId, characterId })), thread: visibleThreads(viewer) }, take: MOST_OPEN, select: sceneSelect }),
  ]);
  const scenes = rows.map((p) => present(p, fresh, boards)).sort(newestFirst);
  return { scenes: scenes.slice(0, take), total: new Set(scenes.map((s) => s.threadId)).size };
}

/** Everybody who writes in a thread, in the order they came in. Whoever stepped out comes last. */
export async function castOf(threadId: string, viewerId?: string) {
  const [rows, fresh, thread] = await Promise.all([
    db.threadParticipant.findMany({ where: { threadId }, orderBy: [{ joinedAt: "asc" }, { characterId: "asc" }], select: { ...inCast, character: { select: { ...face, user: { select: { username: true } }, stats: { select: { rank: true } } } } } }),
    newPosts({ threadId }),
    db.thread.findUnique({ where: { id: threadId }, select: { locked: true } }),
  ]);
  const cast = rows.map(role);
  return rows
    .map((p, i) => {
      const me = cast[i];
      const found = fresh.get(`${threadId}:${p.characterId}`);
      const count = found?.count ?? 0;
      return {
        characterId: p.characterId,
        name: callName(p.character),
        portraitUrl: p.character.portraitUrl,
        isNpc: p.character.isNpc,
        rank: p.character.stats?.rank ?? null,
        player: p.character.isSystemNpc ? null : p.character.user.username,
        joinedAt: p.joinedAt,
        lastPostAt: p.lastPostAt,
        posts: p.posts,
        mine: me.playerId === viewerId,
        out: me.out,
        /** No longer played by anybody. */
        gone: p.character.droppedAt !== null,
        newPosts: count,
        firstNew: found?.firstId ?? null,
        status: me.out ? null : turnOf(me, cast, count, thread?.locked ?? false),
        waitingOn: others(me, cast).map(({ row }) => callName(row.character)),
        mayNudge: mayNudge(p),
      };
    })
    .sort((a, b) => Number(a.out) - Number(b.out));
}
export type CastMember = Awaited<ReturnType<typeof castOf>>[number];

/** Who this character has shared the most threads with. Threads that are over count too, and so do the ones they stepped out of. */
export async function coStars(characterId: string, take = 10) {
  return db.$queryRaw<{ characterId: string; name: string; portraitUrl: string | null; isNpc: boolean; shared: number }[]>`
    SELECT c.id AS "characterId", coalesce(nullif(c.alias, ''), c.name) AS name, c."portraitUrl", c."isNpc", count(*)::int AS shared
    FROM thread_participants me
    JOIN thread_participants o ON o."threadId" = me."threadId" AND o."characterId" <> me."characterId"
    JOIN characters c ON c.id = o."characterId" AND c."droppedAt" IS NULL
    WHERE me."characterId" = ${characterId}::uuid AND EXISTS (SELECT 1 FROM posts x WHERE x."threadId" = me."threadId" AND x."isOpening" AND x."moderationStatus" = 'APPROVED')
    GROUP BY c.id ORDER BY shared DESC, max(o."lastPostAt") DESC LIMIT ${take}`;
}
export type CoStar = Awaited<ReturnType<typeof coStars>>[number];

/** For a character's page. Whose turn it is only matters to their player, so the others see which stories are still going. */
export async function scenesOf(viewer: Viewer | null, characterId: string, mine: boolean, take = 6) {
  const where = { characterId, thread: visibleThreads(viewer) } satisfies Prisma.ThreadParticipantWhereInput;
  const [rows, total, going, fresh, boards, stars] = await Promise.all([
    db.threadParticipant.findMany({ where, orderBy: [{ thread: { locked: "asc" } }, { lastPostAt: "desc" }], take, select: sceneSelect }),
    db.threadParticipant.count({ where }),
    db.threadParticipant.count({ where: { ...where, leftAt: null, thread: { AND: [where.thread, { locked: false }] } } }),
    mine ? newPosts({ characterId }) : new Map<string, Fresh>(),
    boardNames(),
    coStars(characterId, 6),
  ]);
  return { total, going, stars, threads: rows.map((p) => ({ ...present(p, fresh, boards), out: p.leftAt !== null, lastOwn: p.lastPostAt })) };
}

/** The threads on a page of a board in which it is this player's turn. */
export const turnsAmong = async (viewerId: string) => new Set([...(await newPosts({ userId: viewerId })).values()].map((f) => f.threadId));
