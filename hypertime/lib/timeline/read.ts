import type { Prisma } from "../../generated/prisma/client";
import { directory, placeTag } from "../atlas/directory";
import { bareText } from "../bare-text";
import { listBoards } from "../boards";
import { comicOfEvent } from "../comics/around";
import { db } from "../db";
import { visibleThreads } from "../forum";
import { mayPlay } from "../npcs/filters";
import { isMod, type Viewer } from "../roles";
import { byPlace } from "../teams";
import { branchesAwake } from "./flag";
import type { Stream, StreamEra, StreamEvent, StreamFace } from "./stream";

type Who = Pick<Viewer, "id" | "role"> | null;

/** One course of events, while branches sleep. */
const mainStream = (): Prisma.TimelineEventWhereInput => (branchesAwake() ? {} : { branchId: null, type: { not: "FLASHPOINT" } });
/** Everybody sees what was approved. A writer also sees their own while it waits. */
const onStream = (viewer: Who): Prisma.TimelineEventWhereInput => ({ AND: [mainStream(), { OR: [{ moderationStatus: "APPROVED" }, ...(viewer ? [{ authorId: viewer.id }] : [])] }] });
const inTime = [{ era: { order: "asc" } }, { sortOrder: "asc" }, { id: "asc" }] satisfies Prisma.TimelineEventOrderByWithRelationInput[];

export const listEras = (): Promise<StreamEra[]> => db.timelineEra.findMany({ orderBy: { order: "asc" } });

const startOf = (text: string) => {
  const plain = bareText(text);
  return plain.length > 170 ? `${plain.slice(0, 168).replace(/\s+\S*$/, "")}…` : plain;
};
const face = (c: { id: string; name: string; alias: string | null; portraitUrl: string | null; isNpc: boolean }): StreamFace => ({ id: c.id, name: c.alias || c.name, portraitUrl: c.portraitUrl, ...(c.isNpc && { npc: true }) });
/** Who shows up on an event. A deleted NPC does not, until they are brought back. */
const onEvent = (ids: string[]): Prisma.CharacterWhereInput => ({ id: { in: ids }, NOT: { isNpc: true, droppedAt: { not: null } } });
const faceOf = { id: true, name: true, alias: true, portraitUrl: true, isNpc: true } as const;

/** The main team of each of these characters. */
async function mainTeams(ids: string[]) {
  const rows = await db.factionMember.findMany({ where: { characterId: { in: ids }, place: 0 }, select: { characterId: true, faction: { select: { slug: true } } } });
  return new Map(rows.map((r) => [r.characterId, r.faction.slug]));
}

/** The whole Time Stream, as this viewer may see it. With `q`, only what mentions those words. */
export async function getStream(viewer: Who, q?: string): Promise<Stream> {
  const awake = branchesAwake();
  const has = q ? { contains: q, mode: "insensitive" as const } : undefined;
  const [eras, rows, teams, branches] = await Promise.all([
    listEras(),
    db.timelineEvent.findMany({
      where: { AND: [onStream(viewer), has ? { OR: [{ title: has }, { description: has }] } : {}] },
      orderBy: inTime,
      select: { id: true, eraId: true, branchId: true, type: true, title: true, dateLabel: true, faction: true, characterIds: true, causedByEventId: true, authorId: true, moderationStatus: true, author: { select: { username: true } } },
    }),
    db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true, color: true } }),
    awake ? db.timelineBranch.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, description: true, splitEventId: true, parentBranchId: true, archived: true } }) : null,
  ]);
  const people = [...new Set(rows.flatMap((e) => e.characterIds))];
  const [characters, mains, starts] = await Promise.all([
    db.character.findMany({ where: onEvent(people), select: faceOf }),
    mainTeams(people),
    // Only the first lines, because there can be hundreds of these.
    db.$queryRaw<{ id: string; start: string }[]>`SELECT id::text, left(description, 420) AS start FROM timeline_events WHERE id = ANY(${rows.map((e) => e.id)}::uuid[])`,
  ]);
  const faces = Object.fromEntries(characters.map((c) => [c.id, face(c)]));
  const words = new Map(starts.map((s) => [s.id, s.start]));
  const events = rows.map((e): StreamEvent => {
    const here = e.characterIds.filter((id) => faces[id]);
    return {
      id: e.id,
      eraId: e.eraId,
      branchId: e.branchId,
      type: e.type,
      title: e.title,
      excerpt: startOf(words.get(e.id) ?? ""),
      dateLabel: e.dateLabel,
      faction: e.faction ?? mains.get(here[0]) ?? null,
      characterIds: here,
      causedBy: e.causedByEventId,
      author: e.author.username,
      mine: e.authorId === viewer?.id,
      status: e.moderationStatus,
    };
  });
  return { eras, events, faces, teams, branches };
}

/** What each person may do with an event. The same answers hold for the website, its API and Skeets. */
export function rightsOver(viewer: Who, event: { authorId: string; type: string; moderationStatus: string }) {
  const admin = viewer?.role === "ADMIN";
  const staff = isMod(viewer);
  const mine = viewer?.id === event.authorId;
  const fixed = event.type === "FIXED_POINT";
  const flash = event.type === "FLASHPOINT";
  return {
    edit: fixed || flash ? admin : mine,
    // A player can take back what nobody else has seen. After that it is part of the story.
    remove: fixed || flash ? admin : staff || (mine && event.moderationStatus !== "APPROVED"),
    fix: staff && !fixed && !flash,
    unfix: admin && fixed,
    report: Boolean(viewer) && !mine && !staff,
  };
}

/** One event with everything on its card. Moderators can open the ones that wait. */
export async function getEvent(viewer: Who, id: string) {
  const e = await db.timelineEvent.findFirst({
    where: { id, ...(isMod(viewer) ? mainStream() : onStream(viewer)) },
    include: {
      era: true,
      author: { select: { username: true, avatarUrl: true } },
      causedBy: { select: { id: true, title: true, moderationStatus: true, authorId: true } },
      effects: { orderBy: inTime, select: { id: true, title: true, moderationStatus: true, authorId: true } },
    },
  });
  if (!e) return null;
  const [found, thread, mains] = await Promise.all([
    db.character.findMany({ where: onEvent(e.characterIds), select: faceOf }),
    e.threadId ? db.thread.findFirst({ where: { id: e.threadId, ...visibleThreads(viewer) }, select: { id: true, title: true } }) : null,
    e.faction ? null : mainTeams(e.characterIds),
  ]);
  const characters = e.characterIds.flatMap((c) => found.filter((x) => x.id === c)).map(face);
  const slug = e.faction ?? mains?.get(characters[0]?.id) ?? null;
  const team = slug ? await db.faction.findUnique({ where: { slug }, select: { slug: true, name: true, color: true } }) : null;
  const seen = (x: { id: string; title: string; moderationStatus: string; authorId: string }) => x.moderationStatus === "APPROVED" || x.authorId === viewer?.id;
  const rights = rightsOver(viewer, e);
  const comic = await comicOfEvent(viewer, e);
  return {
    id: e.id,
    type: e.type,
    title: e.title,
    description: e.description,
    dateLabel: e.dateLabel,
    era: e.era,
    status: e.moderationStatus,
    modComment: viewer?.id === e.authorId || isMod(viewer) ? e.modComment : null,
    author: e.author,
    characters,
    team,
    /** The one chosen for it, for the form. `team` can also come from its first character. */
    faction: e.faction,
    thread,
    /** The comic it stands for, or that tells the same thread. */
    comic,
    runId: e.runId,
    place: placeTag(await directory(), e.locationRegionId),
    /** The same for the form, which also keeps a place that is hidden just now. */
    placeId: e.locationRegionId,
    causedBy: e.causedBy && seen(e.causedBy) ? { id: e.causedBy.id, title: e.causedBy.title } : null,
    ledTo: e.effects.filter(seen).map(({ id, title }) => ({ id, title })),
    createdAt: e.createdAt,
    rights,
  };
}
export type EventDetail = NonNullable<Awaited<ReturnType<typeof getEvent>>>;

const shortSelect = { id: true, title: true, type: true, dateLabel: true, characterIds: true, faction: true, era: { select: { name: true, startYear: true, endYear: true, color: true } } } satisfies Prisma.TimelineEventSelect;
export type HistoryItem = Prisma.TimelineEventGetPayload<{ select: typeof shortSelect }>;
const history = (where: Prisma.TimelineEventWhereInput, take = 60): Promise<HistoryItem[]> => db.timelineEvent.findMany({ where: { AND: [mainStream(), { moderationStatus: "APPROVED" }, where] }, orderBy: inTime, take, select: shortSelect });

/** Every approved event this character is in, oldest first. */
export const appearancesOf = (characterId: string) => history({ characterIds: { has: characterId } });

/** The events this thread tells, for the top of its page. */
export const eventsOfThread = (viewer: Who, thread: { id: string }) =>
  db.timelineEvent.findMany({ where: { AND: [onStream(viewer), { threadId: thread.id }] }, orderBy: inTime, take: 4, select: { ...shortSelect, moderationStatus: true } });

/** What was added last, for the front page. */
export const latestEvents = (take: number): Promise<HistoryItem[]> => db.timelineEvent.findMany({ where: { AND: [mainStream(), { moderationStatus: "APPROVED" }] }, orderBy: { createdAt: "desc" }, take, select: shortSelect });

/** A team's own events, and those of whoever has it as their main team when the event names no team. */
export async function historyOfTeam(slug: string) {
  const members = (await db.factionMember.findMany({ where: { place: 0, faction: { slug } }, select: { characterId: true } })).map((m) => m.characterId);
  const found = await history({ OR: [{ faction: slug }, { faction: null, characterIds: { hasSome: members } }] });
  return found.filter((e) => e.faction || members.includes(e.characterIds[0]));
}

/** Events that name a Codex entry, or that have somebody by that name in them. */
export async function eventsNaming(title: string) {
  const people = await db.character.findMany({ where: { OR: [{ name: { equals: title, mode: "insensitive" } }, { alias: { equals: title, mode: "insensitive" } }] }, select: { id: true } });
  const ids = people.map((p) => p.id);
  const found = await history({ OR: [{ title: { contains: title, mode: "insensitive" } }, { characterIds: { hasSome: ids } }] }, 40);
  // "Oa" is not in "Oath".
  const whole = new RegExp(`(?<![\\p{L}\\p{N}])${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu");
  return found.filter((e) => whole.test(e.title) || e.characterIds.some((id) => ids.includes(id)));
}

export async function eventQueue(take: number) {
  const events = await db.timelineEvent.findMany({
    where: { moderationStatus: "PENDING" },
    orderBy: [{ author: { boosterTier: "desc" } }, { updatedAt: "asc" }],
    take,
    include: { era: true, author: { select: { id: true, username: true, boosterTier: true } }, causedBy: { select: { id: true, title: true } } },
  });
  if (events.length === 0) return [];
  const [settled, characters, threads, asked] = await Promise.all([
    db.timelineEvent.findMany({ where: { eraId: { in: events.map((e) => e.eraId) }, moderationStatus: "APPROVED" }, orderBy: inTime, select: { id: true, eraId: true, branchId: true, title: true, type: true, sortOrder: true } }),
    db.character.findMany({ where: onEvent(events.flatMap((e) => e.characterIds)), select: faceOf }),
    db.thread.findMany({ where: { id: { in: events.flatMap((e) => e.threadId ?? []) } }, select: { id: true, title: true } }),
    db.moderationAction.findMany({ where: { action: "TIMELINE_EVENT_DENY", targetId: { in: events.map((e) => e.id) } }, orderBy: { createdAt: "desc" }, distinct: ["targetId"], select: { targetId: true, comment: true } }),
  ]);
  const dir = await directory();
  return events.map((e) => {
    const near = settled.filter((s) => s.eraId === e.eraId && s.branchId === e.branchId);
    return {
      ...e,
      characters: e.characterIds.flatMap((id) => characters.filter((c) => c.id === id)).map(face),
      thread: threads.find((t) => t.id === e.threadId) ?? null,
      before: near.filter((s) => s.sortOrder < e.sortOrder).at(-1) ?? null,
      after: near.find((s) => s.sortOrder > e.sortOrder) ?? null,
      fixedPoints: near.filter((s) => s.type === "FIXED_POINT").map((s) => s.title),
      place: placeTag(dir, e.locationRegionId),
      lastRequest: asked.find((a) => a.targetId === e.id)?.comment ?? null,
    };
  });
}
export type EventQueue = Awaited<ReturnType<typeof eventQueue>>;

/** What the form for an event needs that the page does not already have. */
export async function formChoices(viewer: Viewer, threadId?: string) {
  const [characters, threads] = await Promise.all([
    db.character.findMany({
      // A Fixed Point can be about anybody. A player only speaks for their own characters and NPCs, and for the forum's.
      where: isMod(viewer) ? { approved: true } : { approved: true, ...mayPlay(viewer.id) },
      orderBy: [{ isNpc: "asc" }, { name: "asc" }],
      select: { ...faceOf, userId: true, isSystemNpc: true, memberships: { orderBy: byPlace, take: 1, select: { faction: { select: { slug: true } } } } },
    }),
    db.thread.findMany({
      where: { AND: [visibleThreads(viewer), { OR: [{ id: threadId }, { posts: { some: { authorId: viewer.id } } }].filter((x) => !("id" in x) || x.id) }] },
      orderBy: { lastPostAt: "desc" },
      take: 80,
      select: { id: true, title: true, authorId: true },
    }),
  ]);
  return {
    characters: characters.map((c) => ({ ...face(c), mine: c.userId === viewer.id || c.isSystemNpc, team: c.memberships[0]?.faction.slug ?? null })),
    threads: threads.map((t) => ({ id: t.id, title: t.title })),
  };
}
export type FormChoices = Awaited<ReturnType<typeof formChoices>>;

/** What people are writing in character right now, for the end of the line. */
export async function liveThreads(viewer: Who) {
  const boards = new Map((await listBoards()).filter((b) => b.inCharacter).map((b) => [b.slug, b.name]));
  const rows = await db.thread.findMany({ where: { AND: [visibleThreads(viewer), { locked: false, category: { in: [...boards.keys()] } }] }, orderBy: { lastPostAt: "desc" }, take: 3, select: { id: true, title: true, lastPostAt: true, category: true } });
  return rows.map(({ category, ...t }) => ({ ...t, board: boards.get(category)! }));
}

/** For Skeets: where things stand today. */
export async function presentDay() {
  const [era, fixedPoints, latest] = await Promise.all([
    db.timelineEra.findFirstOrThrow({ where: { protected: true } }),
    db.timelineEvent.count({ where: { type: "FIXED_POINT", moderationStatus: "APPROVED", branchId: null } }),
    db.timelineEvent.findFirst({ where: { type: "EVENT", moderationStatus: "APPROVED", branchId: null }, orderBy: { createdAt: "desc" }, include: { era: true, author: { select: { username: true } } } }),
  ]);
  return { era, fixedPoints, latest };
}
