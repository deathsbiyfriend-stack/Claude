import { db } from "../db";
import { getRanks } from "../economy";
import { fighterInclude } from "../fighters";
import { visibleThreads } from "../forum";
import { isMod, type Viewer } from "../roles";
import type { SideKey, Skirmish as Battle, SummaryRow } from "./engine";
import { assemble, called, namesOf, readSaved } from "./fights";
import type { Fighter } from "../combat-engine";
import { subjectInclude } from "../nemesis/nemesis";
import { fresh } from "../nemesis/read";
import { toolsAgainst } from "../scale/match";
import { PLAIN_SCALE } from "../scale/rules";
import { SKIRMISH } from "./rules";
import { versus, type Ending } from "./words";
import type { Prisma } from "../../generated/prisma/client";

/** Skirmishes, read for the pages. */
const NOBODY = "00000000-0000-0000-0000-000000000000";
const person = { select: { id: true, name: true, alias: true, portraitUrl: true, droppedAt: true, isNpc: true } } as const;
const stageOf = (f: { outcome: string | null; startedAt: Date | null }) => (f.outcome ? ("OVER" as const) : f.startedAt ? ("LIVE" as const) : ("LOBBY" as const));

/** Everybody of theirs somebody could bring: the characters they play, and then their NPCs. */
export async function peopleToBring(userId: string) {
  const rows = await db.character.findMany({ where: { userId, approved: true, droppedAt: null, isSystemNpc: false, stats: { isNot: null } }, orderBy: [{ isNpc: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true } });
  return rows.map((c) => ({ id: c.id, name: called(c), portraitUrl: c.portraitUrl, isNpc: c.isNpc }));
}
export type Bring = Awaited<ReturnType<typeof peopleToBring>>[number];

async function sizesOf(seats: { characterId: string; side: SideKey }[]) {
  if (!seats.some((s) => s.side === "A") || !seats.some((s) => s.side === "B")) return null;
  const [ranks, sheets] = await Promise.all([getRanks(), db.character.findMany({ where: { id: { in: seats.map((s) => s.characterId) } }, include: { ...subjectInclude, immunities: { where: { status: "ACTIVE" } } } })]);
  const people = (side: SideKey) => sheets.filter((c) => seats.some((s) => s.characterId === c.id && s.side === side)).flatMap((c) => fresh(c, ranks) ?? []);
  const sides = { A: people("A"), B: people("B") };
  const sized = (list: Fighter[]) => list.map((f) => ({ name: f.name, scale: f.scale ?? PLAIN_SCALE }));
  const top = (list: Fighter[]) => [...list].sort((a, b) => (b.scale ?? PLAIN_SCALE) - (a.scale ?? PLAIN_SCALE))[0];
  const [a, b] = [top(sides.A), top(sides.B)];
  if (!a || !b) return null;
  const [small, big] = (a.scale ?? PLAIN_SCALE) > (b.scale ?? PLAIN_SCALE) ? [sides.B, a] : [sides.A, b];
  return { A: sized(sides.A), B: sized(sides.B), tools: small.flatMap((f) => toolsAgainst(f, big)) };
}

/** The newest skirmish in a thread, or null. One that was called off before it began leaves nothing behind. */
export async function getSkirmish(threadId: string, viewer: Viewer | null) {
  const f = await db.skirmish.findFirst({
    where: { encounter: { threadId }, OR: [{ outcome: null }, { startedAt: { not: null } }] },
    orderBy: { createdAt: "desc" },
    include: {
      owner: { select: { id: true, username: true } },
      seats: { orderBy: { createdAt: "asc" }, include: { character: person, user: { select: { username: true } } } },
      rematches: { where: { OR: [{ outcome: null }, { outcome: { not: "CANCELLED" } }] }, take: 1, select: { encounter: { select: { threadId: true } } } },
      encounter: { select: { id: true, combatants: { include: fighterInclude } } },
    },
  });
  if (!f) return null;
  const stage = stageOf(f);
  const names = namesOf(f);
  const seats = f.seats.map((s) => ({ id: s.id, side: s.side as SideKey, status: s.status, ready: s.ready, userId: s.userId, player: s.user.username, characterId: s.characterId, name: called(s.character), portraitUrl: s.character.portraitUrl, isNpc: s.character.isNpc, coins: s.coins }));
  const battle: Battle | null = stage === "LIVE" ? assemble(f, f.encounter.combatants, await getRanks()) : null;
  const mine = seats.filter((s) => s.userId === viewer?.id && s.status !== "OUT");
  const there = mine.filter((s) => s.status === "IN");
  const invited = mine.find((s) => s.status === "INVITED") ?? null;
  const free = (side: SideKey) => seats.filter((s) => s.side === side && s.status === "IN").length < (side === "A" ? f.roomA : f.roomB);
  // Sides they could still stand on: their own once they have one, and the one they were asked to.
  const sides = (["A", "B"] as const).filter((side) => (there.length > 0 ? there[0].side === side : f.join === "OPEN" || invited?.side === side));
  const bring = viewer && stage === "LOBBY" && sides.length > 0 ? (await peopleToBring(viewer.id)).filter((c) => !there.some((s) => s.characterId === c.id)) : [];
  const packs = viewer && battle && there.length > 0 ? await db.inventory.findMany({ where: { userId: viewer.id, quantity: { gt: 0 }, item: { type: "CONSUMABLE" } }, select: { itemId: true, quantity: true, item: { select: { name: true, value: true } } } }) : [];
  return {
    /** How big everybody is who is in, before it begins, and which attacks get through to the biggest of the bigger side. */
    sizes: stage === "LOBBY" ? await sizesOf(seats.filter((s) => s.status === "IN")) : null,
    id: f.id,
    threadId,
    encounterId: f.encounterId,
    stage,
    owner: f.owner,
    names,
    rooms: { A: f.roomA, B: f.roomB },
    join: f.join as "OPEN" | "INVITE",
    allReady: f.allReady,
    /** Everybody can be asked whether they are ready again. */
    mayAsk: !f.askedAt || Date.now() - f.askedAt.getTime() >= SKIRMISH.askAgain * 60 * 60_000,
    hours: f.hours,
    limit: f.roundLimit,
    friendlyFire: f.friendlyFire,
    deadline: f.hours === null ? null : (f.deadline?.toISOString() ?? null),
    pausedAt: f.pausedAt?.toISOString() ?? null,
    timeLeft: f.timeLeft,
    pausesLeft: Math.max(0, SKIRMISH.pauses - f.pauses),
    outcome: f.outcome as Ending | null,
    how: f.how,
    rounds: f.rounds,
    coins: f.coins,
    seats,
    battle,
    summary: (f.summary as SummaryRow[] | null) ?? null,
    rematch: f.rematches[0]?.encounter.threadId ?? null,
    me: { owner: viewer?.id === f.ownerId, mod: isMod(viewer), there, invited, was: seats.some((s) => s.userId === viewer?.id && s.status !== "INVITED"), sides: sides.filter((side) => free(side) || there.some((s) => s.side === side && !s.isNpc)), bring, packs: packs.map((p) => ({ id: p.itemId, name: p.item.name, heal: p.item.value, quantity: p.quantity })) },
  };
}
export type SkirmishView = NonNullable<Awaited<ReturnType<typeof getSkirmish>>>;

// ---- Lists of them

const PER_PAGE = 20;
const row = {
  id: true,
  nameA: true,
  nameB: true,
  roomA: true,
  roomB: true,
  join: true,
  hours: true,
  friendlyFire: true,
  outcome: true,
  how: true,
  rounds: true,
  coins: true,
  pausedAt: true,
  state: true,
  createdAt: true,
  startedAt: true,
  endedAt: true,
  ownerId: true,
  owner: { select: { username: true } },
  seats: { where: { status: { in: ["IN", "OUT"] } }, orderBy: { createdAt: "asc" }, select: { side: true, status: true, mvp: true, userId: true, character: person } },
  encounter: { select: { threadId: true, combatants: { select: { characterId: true, hp: true, maxHp: true } }, thread: { select: { title: true } } } },
} satisfies Prisma.SkirmishSelect;
type Row = Prisma.SkirmishGetPayload<{ select: typeof row }>;
const show = (f: Row) => {
  const stage = stageOf(f);
  const team = (side: SideKey) => {
    const people = f.seats.filter((s) => s.side === side);
    const bodies = f.encounter.combatants.filter((c) => people.some((s) => s.character.id === c.characterId));
    return {
      name: namesOf(f)[side],
      room: side === "A" ? f.roomA : f.roomB,
      /** How much of their HP they have left, all of them together. */
      health: bodies.length > 0 ? bodies.reduce((n, c) => n + c.hp, 0) / bodies.reduce((n, c) => n + c.maxHp, 0) : 1,
      people: people.map((s) => ({ id: s.character.id, name: called(s.character), portraitUrl: s.character.portraitUrl, mvp: s.mvp, down: bodies.some((c) => c.characterId === s.character.id && c.hp === 0) })),
    };
  };
  const [A, B] = [team("A"), team("B")];
  return {
    id: f.id,
    threadId: f.encounter.threadId,
    title: f.encounter.thread.title,
    stage,
    owner: f.owner.username,
    A,
    B,
    join: f.join as "OPEN" | "INVITE",
    /** Somebody can walk in. */
    open: stage === "LOBBY" && f.join === "OPEN" && (A.people.length < A.room || B.people.length < B.room),
    hours: f.hours,
    friendlyFire: f.friendlyFire,
    outcome: f.outcome as Ending | null,
    how: f.how,
    round: stage === "LIVE" ? (readSaved(f.state)?.s.round ?? 1) : f.rounds,
    side: stage === "LIVE" ? (readSaved(f.state)?.s.side ?? null) : null,
    coins: f.coins,
    paused: Boolean(f.pausedAt),
    when: (f.endedAt ?? f.startedAt ?? f.createdAt).toISOString(),
  };
};
export type SkirmishRow = ReturnType<typeof show>;

/** For the front page: the ones somebody can still join first, then the ones going on. */
export async function skirmishesNow(viewer: Viewer | null, take: number) {
  const rows = await db.skirmish.findMany({ where: { outcome: null, encounter: { thread: visibleThreads(viewer) } }, orderBy: { createdAt: "desc" }, take: 20, select: row });
  return rows.map(show).sort((a, b) => Number(b.open) - Number(a.open)).slice(0, take);
}

export const FILTERS = { join: "You can join", live: "Going on", over: "Finished", mine: "Yours" } as const;
export type HubFilter = keyof typeof FILTERS;

/** The page with all of them. */
export async function skirmishHub(viewer: Viewer | null, { filter, page }: { filter: HubFilter | null; page: number }) {
  const seen = { encounter: { thread: visibleThreads(viewer) }, ...(filter === "mine" && { seats: { some: { userId: viewer?.id ?? NOBODY, status: { in: ["IN" as const, "OUT" as const] } } } }) } satisfies Prisma.SkirmishWhereInput;
  const past: Prisma.SkirmishWhereInput = { ...seen, outcome: { in: ["A", "B", "DRAW"] } };
  const withPast = filter === null || filter === "over" || filter === "mine";
  const [now, history, total] = await Promise.all([
    filter === "over" ? [] : db.skirmish.findMany({ where: { ...seen, outcome: null }, orderBy: { createdAt: "desc" }, take: 60, select: row }),
    withPast ? db.skirmish.findMany({ where: past, orderBy: { endedAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, select: row }) : [],
    withPast ? db.skirmish.count({ where: past }) : 0,
  ]);
  const all = now.map(show);
  return {
    lobbies: filter === "live" ? [] : all.filter((f) => f.stage === "LOBBY" && (filter !== "join" || f.open)),
    live: filter === "join" ? [] : all.filter((f) => f.stage === "LIVE"),
    history: history.map(show),
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    total,
  };
}

/** Everybody somebody could ask to come: all the characters people play, except for their own. */
export async function peopleToAsk(viewer: Viewer) {
  const rows = await db.character.findMany({ where: { approved: true, isNpc: false, droppedAt: null, stats: { isNot: null }, userId: { not: viewer.id } }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, alias: true, user: { select: { username: true } } } });
  return rows.map((c) => ({ id: c.id, name: called(c), player: c.user.username })).sort((a, b) => a.name.localeCompare(b.name));
}
export type Askable = Awaited<ReturnType<typeof peopleToAsk>>[number];

/** Everything a rematch begins with. Whoever asks for it stands on side A now, so the two may change places. */
export async function rematchOf(viewer: Viewer, fightId: string) {
  const f = await db.skirmish.findFirst({ where: { id: fightId, outcome: { not: null }, startedAt: { not: null }, encounter: { thread: visibleThreads(viewer) } }, include: { encounter: { select: { threadId: true, thread: { select: { locked: true, title: true } } } }, seats: { where: { status: { in: ["IN", "OUT"] } }, orderBy: { createdAt: "asc" }, include: { character: { select: { id: true, name: true, alias: true, isNpc: true, approved: true, droppedAt: true } }, user: { select: { username: true } } } } } });
  const mine = f?.seats.filter((s) => s.userId === viewer.id) ?? [];
  if (!f || mine.length === 0) return null;
  const turned = mine[0].side === "B";
  const names = namesOf(f);
  const here = mine.filter((s) => s.character.approved && !s.character.droppedAt);
  const lead = here.find((s) => !s.character.isNpc) ?? here[0] ?? null;
  return {
    id: f.id,
    threadId: f.encounter.thread.locked ? null : f.encounter.threadId,
    names: turned ? { A: names.B, B: names.A } : names,
    rooms: turned ? { A: f.roomB, B: f.roomA } : { A: f.roomA, B: f.roomB },
    join: f.join as "OPEN" | "INVITE",
    allReady: f.allReady,
    hours: f.hours,
    limit: f.roundLimit,
    friendlyFire: f.friendlyFire,
    characterId: lead?.characterId ?? null,
    npcs: here.filter((s) => s !== lead && s.character.isNpc).map((s) => s.characterId),
    invites: f.seats.filter((s) => s.userId !== viewer.id && !s.character.isNpc && s.character.approved && !s.character.droppedAt).map((s) => ({ characterId: s.characterId, side: (turned ? (s.side === "A" ? "B" : "A") : s.side) as SideKey, name: called(s.character), player: s.user.username })),
  };
}
export type Rematch = NonNullable<Awaited<ReturnType<typeof rematchOf>>>;

/** The skirmish a character is in the middle of, for the sign on their page. */
export async function inSkirmish(characterId: string, viewer: Viewer | null) {
  const seat = await db.skirmishSeat.findFirst({ where: { characterId, status: "IN", fight: { outcome: null, startedAt: { not: null }, encounter: { thread: visibleThreads(viewer) } } }, select: { side: true, fight: { select: { nameA: true, nameB: true, rounds: true, encounter: { select: { threadId: true } } } } } });
  return seat && { threadId: seat.fight.encounter.threadId, title: versus(namesOf(seat.fight)), round: seat.fight.rounds };
}

/** For the desk on the home page: whatever somebody is waiting for the viewer to do. */
export async function skirmishTasks(viewer: Viewer) {
  const fights = await db.skirmish.findMany({
    where: { outcome: null, seats: { some: { userId: viewer.id, status: { in: ["IN", "INVITED"] } } } },
    select: { id: true, ownerId: true, nameA: true, nameB: true, roomA: true, roomB: true, state: true, pausedAt: true, startedAt: true, askedAt: true, allReady: true, encounter: { select: { threadId: true } }, seats: { select: { side: true, status: true, ready: true, userId: true, characterId: true, character: { select: { name: true, alias: true } } } } },
  });
  const out: { key: string; title: string; detail: string | null; href: string; tone: "fight" }[] = [];
  for (const f of fights) {
    const href = `/threads/${f.encounter.threadId}#fight`;
    const title = versus(namesOf(f));
    const add = (key: string, words: string, detail: string) => out.push({ key: `skirmish-${key}:${f.id}`, title: words, detail, href, tone: "fight" });
    const mine = f.seats.filter((s) => s.userId === viewer.id);
    const invited = mine.find((s) => s.status === "INVITED");
    const saved = readSaved(f.state);
    if (invited) add("in", `${called(invited.character)} is wanted in a skirmish`, `${title}, with ${namesOf(f)[invited.side]}. Say yes or no.`);
    else if (saved) {
      const up = mine.filter((s) => saved.s.side === s.side && saved.fighters[s.characterId]?.state === "IN" && saved.fighters[s.characterId].moved < saved.s.round);
      if (up.length > 0 && !f.pausedAt) add("go", `Your move: ${up.length === 1 ? called(up[0].character) : namesOf(f)[saved.s.side]}`, `Round ${saved.s.round} of ${title}.`);
    } else {
      const there = f.seats.filter((s) => s.status === "IN");
      const both = new Set(there.map((s) => s.side)).size === 2;
      const full = there.length >= f.roomA + f.roomB;
      if (f.ownerId === viewer.id) {
        if (both && (full || there.every((s) => s.ready))) add("full", `Everybody is ready for ${title}`, "You can begin.");
      } else if (both && (f.askedAt || f.allReady) && mine.some((s) => s.status === "IN" && !s.ready)) add("ready", `Are you ready for ${title}?`, "Everybody is waiting to begin.");
    }
  }
  return out;
}
