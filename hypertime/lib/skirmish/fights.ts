import { ApiError } from "../api";
import { pickStats } from "../attributes";
import { threadTurned } from "../comics/count";
import { db, type Tx } from "../db";
import { finishDraft } from "../drafts";
import { getRanks } from "../economy";
import { fighterData, fighterInclude, takeItem, toAbilitySpecs, toFighter } from "../fighters";
import { assertFonts } from "../font-shop";
import { createThread, onPosted, visibleThreads } from "../forum";
import { audit } from "../moderation";
import { notify, threadChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import { RULES } from "../rules";
import { getRank, maxEnergy, maxHp, type Rank } from "../stats";
import { callOff as stopped, makeMove, plainLog, ready as readyOn, startSkirmish, summarize, takeOut, timeUp, type Corner, type SideKey, type Skirmish as Battle, type SkirmishEvent, type SkirmishState } from "./engine";
import { assertEffort, noteAllOut } from "../scale/fights";
import { payFor, settle } from "./rewards";
import { SKIRMISH } from "./rules";
import type { ActInput, SkirmishSettings } from "./schemas";
import { clockWords, versus, type Names } from "./words";
import type { Prisma } from "../../generated/prisma/client";

/**
 * Skirmishes on the server. The rules are in engine.ts, and this is everything around them: who is on which side, when it
 * begins, what the clock does, and one post in the thread for every move.
 */
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

export const called = (c: { name: string; alias: string | null }) => c.alias || c.name;
const where = (threadId: string, postId?: string) => `/threads/${threadId}${postId ? `#post-${postId}` : "#fight"}`;
const json = (value: unknown) => value as Prisma.InputJsonValue;
export const namesOf = (f: { nameA: string; nameB: string }): Names => ({ A: f.nameA, B: f.nameB });

// ---- What is saved between two moves

type CornerState = Pick<Corner, "side" | "state" | "moved" | "missed" | "covering" | "watch" | "revived" | "tally">;
export type Saved = { s: SkirmishState; order: string[]; fighters: Record<string, CornerState> };
export const readSaved = (value: unknown) => value as Saved | null;

const fightInclude = {
  owner: { select: { id: true, username: true } },
  seats: { orderBy: { createdAt: "asc" }, include: { character: { select: { id: true, name: true, alias: true, isNpc: true } } } },
  encounter: { include: { thread: { select: { id: true, title: true, locked: true } }, combatants: { include: fighterInclude } } },
} satisfies Prisma.SkirmishInclude;
export type FightRow = Prisma.SkirmishGetPayload<{ include: typeof fightInclude }>;

/** Puts the fight back together from what was saved and from everybody's sheets. */
export function assemble(fight: Pick<FightRow, "nameA" | "nameB" | "roundLimit" | "friendlyFire" | "state">, rows: FightRow["encounter"]["combatants"], ranks: Rank[]): Battle {
  const saved = readSaved(fight.state)!;
  const fighters = saved.order.flatMap((id) => {
    const row = rows.find((r) => r.characterId === id);
    if (row) return { ...toFighter(row, ranks), ...saved.fighters[id] };
    // Somebody who had left already and has been erased since. The others go on.
    if (saved.fighters[id].state === "OUT") return [];
    throw new ApiError(409, "Somebody in this fight is gone. Ask a moderator to end it.");
  });
  return { names: namesOf(fight), limit: fight.roundLimit ?? RULES.maxRounds, friendlyFire: fight.friendlyFire, fighters, s: saved.s };
}
function pack(b: Battle): Saved {
  const part = ({ side, state, moved, missed, covering, watch, revived, tally }: Corner): CornerState => ({ side, state, moved, missed, covering, watch, revived, tally });
  return { s: b.s, order: b.fighters.map((f) => f.characterId), fighters: Object.fromEntries(b.fighters.map((f) => [f.characterId, part(f)])) };
}

/** Without a clock there is still a day on which nobody waits any longer. */
const until = (hours: number | null, now = Date.now()) => new Date(now + (hours === null ? SKIRMISH.quietDays * DAY : hours * HOUR));

/** Saves everybody, starts the next clock when a move was made, and closes the fight if this was the end of it. Returns what a win pays. */
async function save(tx: Tx, fight: FightRow, b: Battle, pending: SkirmishEvent[], { fresh = true } = {}) {
  const rows = new Map(fight.encounter.combatants.map((r) => [r.characterId, r]));
  for (const f of b.fighters) {
    const row = rows.get(f.characterId);
    if (row) await tx.combatant.update({ where: { id: row.id }, data: fighterData(f) });
  }
  const { outcome } = b.s;
  const pay = outcome?.winner ? await payFor(tx, fight, b, outcome.winner) : null;
  await tx.skirmish.update({
    where: { id: fight.id },
    data: {
      state: json(pack(b)),
      pending: json(pending),
      rounds: b.s.round,
      ...(fresh && !outcome && { deadline: until(fight.hours), nudges: 0 }),
      ...(outcome && { outcome: outcome.how === "called" ? "CANCELLED" : (outcome.winner ?? "DRAW"), how: outcome.how, endedAt: new Date(), deadline: null, pausedAt: null, timeLeft: null, summary: json(summarize(b)), coins: pay?.most ?? 0 }),
    },
  });
  await tx.encounter.update({ where: { id: fight.encounterId }, data: { round: b.s.round, ...(outcome && { status: "ENDED" }) } });
  const away = b.fighters.filter((f) => f.state === "OUT").map((f) => f.characterId);
  if (away.length > 0) await tx.skirmishSeat.updateMany({ where: { fightId: fight.id, characterId: { in: away } }, data: { status: "OUT" } });
  if (outcome) {
    const all = summarize(b);
    for (const seat of fight.seats) {
      const row = all.find((r) => r.id === seat.characterId);
      if (row) await tx.skirmishSeat.update({ where: { id: seat.id }, data: { score: row.score, mvp: row.best, coins: pay?.seats.get(seat.id) ?? 0 } });
    }
  }
  return pay?.most ?? 0;
}

/** Everything about one fight, with its row locked so that two moves at once take turns. */
async function lock(tx: Tx, fightId: string) {
  await tx.$queryRaw`SELECT 1 FROM skirmishes WHERE id = ${fightId}::uuid FOR UPDATE`;
  const fight = await tx.skirmish.findUnique({ where: { id: fightId }, include: fightInclude });
  if (!fight) throw new ApiError(404, "That skirmish does not exist.");
  return fight;
}
const isLive = (fight: FightRow) => fight.outcome === null && fight.encounter.status === "ACTIVE";
const inLobby = (fight: FightRow) => {
  if (fight.outcome || fight.encounter.status === "ENDED" || fight.encounter.status === "DECLINED") throw new ApiError(409, "That skirmish is over.");
  if (fight.encounter.status === "ACTIVE") throw new ApiError(409, "It has begun, so nothing about the sides can change any more.");
  if (fight.encounter.thread.locked) throw new ApiError(409, "This thread is locked.");
};
const assertOwner = (viewer: Viewer, fight: FightRow) => {
  if (fight.ownerId !== viewer.id) throw new ApiError(403, `Only ${fight.owner.username} can do that, because they opened it.`);
};
const seen = async (tx: Tx, viewer: Viewer, fight: FightRow) => {
  if (!(await tx.thread.count({ where: { id: fight.encounter.threadId, ...visibleThreads(viewer) } }))) throw new ApiError(404, "That skirmish does not exist.");
};
const inOn = (fight: Pick<FightRow, "seats">, side?: SideKey) => fight.seats.filter((s) => s.status === "IN" && (!side || s.side === side));
const roomOn = (fight: Pick<FightRow, "roomA" | "roomB">, side: SideKey) => (side === "A" ? fight.roomA : fight.roomB);
const playerIn = (fight: Pick<FightRow, "seats">, characterId: string) => fight.seats.find((s) => s.characterId === characterId)?.userId;
const users = (seats: { userId: string }[]) => [...new Set(seats.map((s) => s.userId))];

// ---- Telling people

type Told = { fight: FightRow; b: Battle; /** Whoever just moved knows already. */ by?: string; events: SkirmishEvent[] };
/**
 * Everybody hears about it once a round, when their side can move, and once more when they are the last one it waits for.
 * In a fight of four against four, one message for every move would be far too many.
 */
async function tell({ fight, b, by, events }: Told) {
  const { thread } = fight.encounter;
  const { s } = b;
  await threadTurned(thread.id);
  threadChanged(thread.id);
  if (s.outcome) return settle(fight.id, by);
  const href = where(thread.id);
  const news: Promise<void>[] = [];
  const send = (userId: string | undefined, title: string, body: string) => void (userId && userId !== by && news.push(notify(userId, { type: "COMBAT", title, body, href })));
  const due = readyOn(b, s.side);
  const moved = b.fighters.some((f) => f.side === s.side && f.moved === s.round && f.state === "IN");
  const time = fight.hours === null ? "" : ` ${clockWords(fight.hours)}.`;
  if (!moved || due.length === 1) {
    for (const userId of users(due.map((f) => ({ userId: playerIn(fight, f.characterId) ?? "" })))) {
      const theirs = due.filter((f) => playerIn(fight, f.characterId) === userId).map((f) => f.name);
      send(userId, `Your move: ${theirs.length === 1 ? theirs[0] : b.names[s.side]}`, `${moved ? "You are the last one on your side to move in" : "Round"} ${moved ? `round ${s.round}` : s.round} of ${versus(b.names)}.${due.length > theirs.length && !moved ? " Whoever is first takes it." : ""}${time}`);
    }
  }
  for (const e of events) {
    const who = "who" in e ? b.fighters.find((f) => f.name === e.who) : undefined;
    if (e.type === "down") send(who && playerIn(fight, who.characterId), `${e.who} is down`, `The others on your side can go on${b.fighters.some((f) => f.side === who?.side && f.abilities.some((a) => a.support?.kind === "revive")) ? ", and one of them can bring you back" : ""}.`);
    if (e.type === "left" && e.silent) send(who && playerIn(fight, who.characterId), `${e.who} went down`, `The clock ran out on them ${SKIRMISH.misses} times in a row.`);
  }
  await Promise.all(news);
}
const everybody = (fight: FightRow, title: string, body: string, except?: string) =>
  Promise.all(users(inOn(fight)).filter((id) => id !== except).map((id) => notify(id, { type: "COMBAT", title, body, href: where(fight.encounter.threadId) })));

// ---- Opening one

export type OpenInput = Omit<SkirmishSettings, never> & {
  /** In a thread that is there already, or in a new one. */
  place: { threadId: string } | { title: string; category: string; content: string; themeSongUrl?: string | null };
  characterId: string;
  npcs: string[];
  invites: { characterId: string; side: SideKey }[];
  rematchOf?: string | null;
};

/** One of somebody's own, whom they can bring: a character they play, or an NPC of theirs. */
async function bringing(tx: Tx | typeof db, viewer: Viewer, characterId: string) {
  const c = await tx.character.findUnique({ where: { id: characterId }, include: { stats: { select: { total: true } } } });
  if (c?.isSystemNpc) throw new ApiError(400, "The forum’s NPCs stay out of skirmishes. Bring one of your own.");
  if (!c || c.userId !== viewer.id || c.droppedAt) throw new ApiError(404, "Choose one of your characters.");
  if (!c.approved || !c.stats) throw new ApiError(409, `${called(c)} is not approved for play yet.`);
  return c;
}

/** Opens a skirmish in a thread. Whoever does stands on side A, and it begins once both sides have somebody. */
export async function openSkirmish(viewer: Viewer, input: OpenInput) {
  const extra = [...new Set(input.npcs)].filter((id) => id !== input.characterId);
  const mine = [await bringing(db, viewer, input.characterId), ...(await Promise.all(extra.map((id) => bringing(db, viewer, id))))];
  if (mine.filter((c) => !c.isNpc).length > 1) throw new ApiError(400, "Everybody brings one character they play. The others have to be NPCs.");
  if (mine.length > input.roomA) throw new ApiError(400, `${input.nameA} has room for ${input.roomA}.`, { roomA: `You are bringing ${mine.length}.` });
  const names = namesOf(input);

  let rematchOfId: string | null = null;
  if (input.rematchOf) {
    const old = await db.skirmish.findFirst({ where: { id: input.rematchOf, outcome: { not: null }, seats: { some: { userId: viewer.id, status: { in: ["IN", "OUT"] } } } }, select: { id: true, rematches: { where: { OR: [{ outcome: null }, { outcome: { not: "CANCELLED" } }] }, take: 1, select: { id: true } } } });
    if (!old) throw new ApiError(404, "There is no such skirmish to have a rematch of.");
    if (old.rematches.length > 0) throw new ApiError(409, "Somebody has opened a rematch of that one already.");
    rematchOfId = old.id;
  }

  const fresh = "threadId" in input.place ? null : input.place;
  if ("threadId" in input.place) {
    const thread = await db.thread.findFirst({ where: { id: input.place.threadId, ...visibleThreads(viewer) }, select: { locked: true } });
    if (!thread) throw new ApiError(404, "That thread does not exist.");
    if (thread.locked) throw new ApiError(409, "This thread is locked.");
  }
  const thread = fresh ? await createThread(viewer, { ...fresh, title: fresh.title || versus(names), characterId: input.characterId, draft: "new-skirmish" }) : { id: (input.place as { threadId: string }).threadId, coins: 0 };
  let fightId: string;
  try {
    fightId = await db.$transaction(async (tx) => {
      // Two people opening one in the same thread at the same moment: the second waits here, and then sees the first.
      await tx.$queryRaw`SELECT 1 FROM threads WHERE id = ${thread.id}::uuid FOR UPDATE`;
      if (await tx.encounter.count({ where: { threadId: thread.id, status: { in: ["CHALLENGED", "ACTIVE"] } } })) throw new ApiError(409, "This thread already has a fight, or one that is about to begin.");
      const { nameA, nameB, roomA, roomB, join, allReady, hours, limit, friendlyFire } = input;
      const encounter = await tx.encounter.create({
        data: {
          threadId: thread.id,
          kind: "SKIRMISH",
          skirmish: { create: { ownerId: viewer.id, nameA, nameB, roomA, roomB, join, allReady, hours, roundLimit: limit, friendlyFire, rematchOfId, seats: { create: mine.map((c) => ({ characterId: c.id, userId: viewer.id, side: "A" as const, ready: true })) } } },
        },
        select: { skirmish: { select: { id: true } } },
      });
      return encounter.skirmish!.id;
    });
  } catch (error) {
    if (fresh) await db.thread.delete({ where: { id: thread.id } });
    throw error;
  }
  const asked = new Map(input.invites.map((i) => [i.characterId, i]));
  for (const i of asked.values()) await invite(viewer, fightId, i).catch((error) => void (error instanceof ApiError || console.error(error)));
  threadChanged(thread.id);
  return { id: fightId, threadId: thread.id, coins: thread.coins };
}

/** Changes how it is played, before it begins. Whoever had said yes to something else is asked again. */
export async function changeSkirmish(viewer: Viewer, fightId: string, input: SkirmishSettings) {
  const fight = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    assertOwner(viewer, fight);
    inLobby(fight);
    for (const side of ["A", "B"] as const) if (inOn(fight, side).length > roomOn(input, side)) throw new ApiError(409, `${namesOf(input)[side]} already has ${inOn(fight, side).length}.`, { [`room${side}`]: `There are ${inOn(fight, side).length} already.` });
    const { nameA, nameB, roomA, roomB, join, allReady, hours, limit, friendlyFire } = input;
    await tx.skirmish.update({ where: { id: fightId }, data: { nameA, nameB, roomA, roomB, join, allReady, hours, roundLimit: limit, friendlyFire } });
    const other = hours !== fight.hours || limit !== fight.roundLimit || friendlyFire !== fight.friendlyFire;
    if (other) await tx.skirmishSeat.updateMany({ where: { fightId, userId: { not: viewer.id } }, data: { ready: false } });
    return fight;
  });
  threadChanged(fight.encounter.threadId);
}

// ---- Who is on which side

/** A place for one of the viewer's own. A second character they play takes the place of the first, and NPCs come on top. */
export async function joinSkirmish(viewer: Viewer, fightId: string, input: { characterId: string; side: SideKey }) {
  const done = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    await seen(tx, viewer, fight);
    inLobby(fight);
    const c = await bringing(tx, viewer, input.characterId);
    const mine = fight.seats.filter((s) => s.userId === viewer.id);
    const there = mine.filter((s) => s.status === "IN");
    const asked = mine.find((s) => s.status === "INVITED");
    if (there.some((s) => s.characterId === c.id)) throw new ApiError(409, `${called(c)} is there already.`);
    if (fight.join === "INVITE" && there.length === 0 && !asked) throw new ApiError(403, `This one is by invitation. Ask ${fight.owner.username} for one.`);
    const names = namesOf(fight);
    if (there.length > 0 && there[0].side !== input.side) throw new ApiError(400, `You are on the side of ${names[there[0].side]}, and everybody you bring stands there as well.`);
    if (fight.join === "INVITE" && asked && asked.side !== input.side) throw new ApiError(400, `You were asked to stand with ${names[asked.side]}.`);
    const instead = c.isNpc ? undefined : there.find((s) => !s.character.isNpc);
    if (!instead && inOn(fight, input.side).length >= roomOn(fight, input.side)) throw new ApiError(409, `${names[input.side]} is full.`);
    await tx.skirmishSeat.deleteMany({ where: { fightId, userId: viewer.id, OR: [{ status: { not: "IN" } }, ...(instead ? [{ id: instead.id }] : [])] } });
    await tx.skirmishSeat.create({ data: { fightId, characterId: c.id, userId: viewer.id, side: input.side, ready: fight.ownerId === viewer.id } });
    const first = there.length === 0;
    const both = inOn(fight, "A").length + (input.side === "A" ? 1 : 0) > 0 && inOn(fight, "B").length + (input.side === "B" ? 1 : 0) > 0;
    return { fight, name: called(c), first, both };
  });
  const { fight, name, first, both } = done;
  if (first && fight.ownerId !== viewer.id) await notify(fight.ownerId, { type: "COMBAT", title: `${name} stands with ${namesOf(fight)[input.side]}`, body: both ? "Both sides have somebody, so it can begin." : "The other side still needs somebody.", href: where(fight.encounter.threadId) });
  threadChanged(fight.encounter.threadId);
}

export async function invite(viewer: Viewer, fightId: string, input: { characterId: string; side: SideKey }) {
  const { fight, to } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    assertOwner(viewer, fight);
    inLobby(fight);
    const c = await tx.character.findFirst({ where: { id: input.characterId, approved: true, isNpc: false } });
    if (!c) throw new ApiError(404, "That character is not available.");
    if (c.userId === viewer.id) throw new ApiError(400, "That one is yours. Bring them yourself.");
    const seat = fight.seats.find((s) => s.userId === c.userId && s.status !== "OUT");
    if (seat) throw new ApiError(409, seat.status === "INVITED" ? `Their player has been asked already, for ${called(seat.character)}.` : `Their player is there already, with ${called(seat.character)}.`);
    if (inOn(fight, input.side).length >= roomOn(fight, input.side)) throw new ApiError(409, `${namesOf(fight)[input.side]} is full.`);
    if (fight.seats.filter((s) => s.status === "INVITED").length >= SKIRMISH.invites) throw new ApiError(409, `${SKIRMISH.invites} people have been asked already. Wait for an answer first.`);
    await tx.skirmishSeat.deleteMany({ where: { fightId, characterId: c.id, status: "OUT" } });
    await tx.skirmishSeat.create({ data: { fightId, characterId: c.id, userId: c.userId, side: input.side, status: "INVITED" } });
    return { fight, to: c };
  });
  await notify(to.userId, { type: "COMBAT", title: `${viewer.username} wants ${called(to)} in a skirmish`, body: `${versus(namesOf(fight))}, and you would stand with ${namesOf(fight)[input.side]}. Say yes or no in "${fight.encounter.thread.title}".`, href: where(fight.encounter.threadId) });
  threadChanged(fight.encounter.threadId);
}

/** Whoever opened it takes somebody off the list again. */
export async function removeSeat(viewer: Viewer, fightId: string, seatId: string) {
  const { fight, seat } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    assertOwner(viewer, fight);
    inLobby(fight);
    const seat = fight.seats.find((s) => s.id === seatId);
    if (!seat) throw new ApiError(409, "They are not on the list any more.");
    if (seat.userId === viewer.id) throw new ApiError(400, "That one is yours.");
    await tx.skirmishSeat.delete({ where: { id: seat.id } });
    return { fight, seat };
  });
  if (seat.status === "IN") await notify(seat.userId, { type: "COMBAT", title: `No place for ${called(seat.character)} this time`, body: `${versus(namesOf(fight))} goes ahead without them.`, href: where(fight.encounter.threadId) });
  threadChanged(fight.encounter.threadId);
  await beginIfReady(fightId);
}

/** Gives up a place or an invitation, before it begins. In the middle of a fight, giving up is a move. */
export async function leaveSkirmish(viewer: Viewer, fightId: string, seatId?: string | null) {
  const { fight, gone, left } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    inLobby(fight);
    const mine = fight.seats.filter((s) => s.userId === viewer.id && s.status !== "OUT");
    const gone = mine.filter((s) => !seatId || s.id === seatId);
    if (gone.length === 0) throw new ApiError(409, "You are not on the list.");
    const left = mine.length - gone.length;
    if (fight.ownerId === viewer.id && left === 0) throw new ApiError(409, "You opened this one, so somebody of yours has to be there. Bring somebody else first, or call it off.");
    await tx.skirmishSeat.deleteMany({ where: { id: { in: gone.map((s) => s.id) } } });
    return { fight, gone, left };
  });
  if (left === 0) await notify(fight.ownerId, { type: "COMBAT", title: gone[0].status === "INVITED" ? `${called(gone[0].character)} turned you down` : `${called(gone[0].character)} backed out`, body: fight.encounter.thread.title, href: where(fight.encounter.threadId) });
  threadChanged(fight.encounter.threadId);
  await beginIfReady(fightId);
}

// ---- Beginning

/** Says that the viewer is ready, or not after all. With "everybody has to be ready", the last one begins it. */
export async function setReady(viewer: Viewer, fightId: string, on: boolean) {
  const fight = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    inLobby(fight);
    const { count } = await tx.skirmishSeat.updateMany({ where: { fightId, userId: viewer.id, status: "IN" }, data: { ready: on } });
    if (count === 0) throw new ApiError(409, "You are not on the list.");
    return fight;
  });
  threadChanged(fight.encounter.threadId);
  return { started: on && (await beginIfReady(fightId)) };
}
async function beginIfReady(fightId: string) {
  const fight = await db.skirmish.findUnique({ where: { id: fightId }, select: { allReady: true, startedAt: true, outcome: true, seats: { where: { status: "IN" }, select: { side: true, ready: true } } } });
  if (!fight?.allReady || fight.startedAt || fight.outcome || !fight.seats.every((s) => s.ready) || new Set(fight.seats.map((s) => s.side)).size < 2) return false;
  try {
    await launch(fightId);
    return true;
  } catch (error) {
    // Somebody else was faster, or somebody cannot play right now. The button is still there, and it says why.
    if (error instanceof ApiError) return false;
    throw error;
  }
}

/** Asks everybody who has not said so yet whether they are ready. */
export async function askReady(viewer: Viewer, fightId: string) {
  const { fight, to } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    inLobby(fight);
    if (!inOn(fight).some((s) => s.userId === viewer.id)) throw new ApiError(403, "Only somebody who is in it can ask.");
    if (inOn(fight, "A").length === 0 || inOn(fight, "B").length === 0) throw new ApiError(409, "Both sides need somebody first.");
    if (fight.askedAt && Date.now() - fight.askedAt.getTime() < SKIRMISH.askAgain * HOUR) throw new ApiError(409, "Everybody has just been asked. Give them some time.");
    const to = users(inOn(fight).filter((s) => !s.ready && s.userId !== viewer.id));
    if (to.length === 0) throw new ApiError(409, "Everybody is ready already.");
    await tx.skirmish.update({ where: { id: fightId }, data: { askedAt: new Date() } });
    return { fight, to };
  });
  await Promise.all(to.map((id) => notify(id, { type: "COMBAT", title: "Are you ready?", body: `${versus(namesOf(fight))} is about to begin. Say so in "${fight.encounter.thread.title}".`, href: where(fight.encounter.threadId) })));
  threadChanged(fight.encounter.threadId);
}

/** Begins it, with everybody who is in. */
export async function beginSkirmish(viewer: Viewer, fightId: string) {
  const fight = await db.skirmish.findUnique({ where: { id: fightId }, select: { ownerId: true, owner: { select: { username: true } } } });
  if (!fight) throw new ApiError(404, "That skirmish does not exist.");
  if (fight.ownerId !== viewer.id) throw new ApiError(403, `Only ${fight.owner.username} can begin it, because they opened it.`);
  return launch(fightId, viewer.id);
}
async function launch(fightId: string, by?: string) {
  const done = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    inLobby(fight);
    const seats = inOn(fight);
    for (const side of ["A", "B"] as const) if (!seats.some((s) => s.side === side)) throw new ApiError(400, `${namesOf(fight)[side]} still needs somebody.`);
    const sheets = await tx.character.findMany({ where: { id: { in: seats.map((s) => s.characterId) }, approved: true, droppedAt: null, stats: { isNot: null } }, include: { stats: true, abilities: true } });
    const gone = seats.find((s) => !sheets.some((c) => c.id === s.characterId));
    if (gone) throw new ApiError(409, `${called(gone.character)} is not approved for play right now. Take them off the list, or wait for a moderator.`);

    const ranks = await getRanks(tx);
    for (const seat of seats) {
      const c = sheets.find((x) => x.id === seat.characterId)!;
      const stats = pickStats(c.stats!);
      const [hp, energy] = [maxHp(stats, getRank(c.stats!.total, ranks)), maxEnergy(stats, toAbilitySpecs(c.abilities))];
      await tx.combatant.create({ data: { encounterId: fight.encounterId, characterId: c.id, playedById: seat.userId, challenger: seat.side === "A", hp, maxHp: hp, energy, maxEnergy: energy, scale: c.stats!.scale } });
    }
    const rows = await tx.combatant.findMany({ where: { encounterId: fight.encounterId }, include: fighterInclude });
    const team = (side: SideKey) => seats.filter((s) => s.side === side).map((s) => toFighter(rows.find((r) => r.characterId === s.characterId)!, ranks));
    const b = startSkirmish(namesOf(fight), { limit: fight.roundLimit, friendlyFire: fight.friendlyFire }, { A: team("A"), B: team("B") });
    const live = { ...fight, encounter: { ...fight.encounter, combatants: rows } };
    await save(tx, live, b, []);
    await tx.encounter.update({ where: { id: fight.encounterId }, data: { status: "ACTIVE" } });
    await tx.skirmish.update({ where: { id: fightId }, data: { startedAt: new Date() } });
    // Nobody waits for an answer to an invitation any more.
    await tx.skirmishSeat.deleteMany({ where: { fightId, status: { not: "IN" } } });
    const lead = seats.find((s) => s.userId === fight.ownerId) ?? seats[0];
    const post = await tx.post.create({ data: { threadId: fight.encounter.threadId, authorId: lead.userId, characterId: lead.characterId, kind: "COMBAT", content: "", combatLog: json(plainLog(fight.encounterId, b, "start")), moderationStatus: "APPROVED" } });
    await tx.thread.update({ where: { id: fight.encounter.threadId }, data: { lastPostAt: new Date() } });
    return { fight: live, b, post: post.id };
  });
  await tell({ ...done, by, events: [] });
  // The side that does not open hears that it has begun as well.
  const { fight, b } = done;
  const other = users(inOn(fight).filter((s) => s.side !== b.s.side)).filter((id) => id !== by && !inOn(fight, b.s.side).some((s) => s.userId === id));
  await Promise.all(other.map((id) => notify(id, { type: "COMBAT", title: `${versus(b.names)} has begun`, body: `${b.names[b.s.side]} is faster, and moves first.`, href: where(fight.encounter.threadId) })));
  return { postId: done.post };
}

// ---- The fight itself

/** One move by anybody: plays it, saves everybody, and posts the log to the thread with what they wrote. */
export async function act(viewer: Viewer, fightId: string, input: ActInput) {
  await assertFonts(viewer.id, input.narration);
  assertEffort(input.how ?? {}, input.narration);
  // Whatever the clock has decided in the meantime comes first.
  await tick(fightId);
  const done = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (!isLive(fight)) throw new ApiError(409, fight.outcome ? "That fight is over." : "The fight has not begun yet.");
    if (fight.encounter.thread.locked) throw new ApiError(409, "This thread is locked.");
    if (fight.pausedAt) throw new ApiError(409, "The fight is paused.");
    if (playerIn(fight, input.characterId) !== viewer.id) throw new ApiError(403, "You can only move your own characters.");
    const b = assemble(fight, fight.encounter.combatants, await getRanks(tx));
    const giving = input.action.type === "yield";
    if (!giving && (input.round !== b.s.round || input.side !== b.s.side)) throw new ApiError(409, "The fight has moved on since you looked. What you wrote is still here, so look again and choose your move.");

    const { action } = input;
    const { battle, log } = makeMove(fight.encounterId, b, input.characterId, action.type === "item" ? { ...(await takeItem(tx, viewer.id, action.itemId)), on: action.on } : action, input.how);
    log.before = fight.pending as unknown as SkirmishEvent[];
    // Giving up while it is the other side's move does not give them more time for it.
    const coins = await save(tx, fight, battle, [], { fresh: !giving || battle.s.side !== b.s.side || battle.s.round !== b.s.round });
    if (coins > 0) log.coins = coins;
    const post = await tx.post.create({ data: { threadId: fight.encounter.threadId, authorId: viewer.id, characterId: input.characterId, kind: "COMBAT", content: input.narration, combatLog: json(log), moderationStatus: "APPROVED" } });
    await tx.thread.update({ where: { id: fight.encounter.threadId }, data: { lastPostAt: new Date() } });
    return { fight, b: battle, log, post: post.id };
  });
  if (input.narration) await finishDraft(viewer.id, `fight:${done.fight.encounterId}`);
  const coins = input.narration ? await onPosted(done.post) : 0;
  await tell({ ...done, by: viewer.id, events: done.log.events });
  if (done.log.actor) await noteAllOut(viewer, { encounterId: done.fight.encounterId, threadId: done.fight.encounter.threadId, since: done.fight.startedAt ?? done.fight.createdAt }, done.log.actor, (done.log.hits ?? []).map((h) => ({ on: h.target.name, log: h.attack })));
  return { postId: done.post, coins, log: done.log };
}

/** Nobody's move ended it, so the thread gets a last post to say how it did. */
async function closing(tx: Tx, fight: FightRow, b: Battle, events: SkirmishEvent[], coins: number) {
  const log = { ...plainLog(fight.encounterId, b, "end", events), ...(coins > 0 && { coins }) };
  const lead = fight.seats.find((s) => s.characterId === log.actor.characterId);
  await tx.post.create({ data: { threadId: fight.encounter.threadId, authorId: lead?.userId ?? fight.ownerId, characterId: log.actor.characterId, kind: "COMBAT", content: "", combatLog: json(log), moderationStatus: "APPROVED" } });
  await tx.thread.update({ where: { id: fight.encounter.threadId }, data: { lastPostAt: new Date() } });
}
/** Something that nobody chose: what it did waits for the next post, unless it was the end. */
async function without(tx: Tx, fight: FightRow, b: Battle, events: SkirmishEvent[], fresh: boolean) {
  const pending = [...(fight.pending as unknown as SkirmishEvent[]), ...events];
  const coins = await save(tx, fight, b, b.s.outcome ? [] : pending, { fresh });
  if (b.s.outcome) await closing(tx, fight, b, pending, coins);
  return { fight, b, events };
}

/** Guards for everybody who let the clock run out, and passes the move on. */
export async function tick(fightId: string, now = new Date()) {
  const due = await db.skirmish.findFirst({ where: { id: fightId, outcome: null, pausedAt: null, startedAt: { not: null }, deadline: { lte: now } }, select: { hours: true } });
  if (!due) return false;
  if (due.hours === null) return callOff(fightId, { why: `Nobody made a move in ${SKIRMISH.quietDays} days.` });
  const done = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (!isLive(fight) || fight.pausedAt || !fight.deadline || fight.deadline > now) return null;
    // A moderator has closed the thread for now. Nobody loses a move over that.
    if (fight.encounter.thread.locked) return void (await tx.skirmish.update({ where: { id: fightId }, data: { deadline: until(fight.hours, now.getTime()), nudges: 0 } }));
    const b = assemble(fight, fight.encounter.combatants, await getRanks(tx));
    const { battle, events } = timeUp(b);
    return without(tx, fight, battle, events, true);
  });
  if (done) await tell(done);
  return Boolean(done);
}

/** Whoever opened it can stop the clock twice, and staff whenever they need to. It starts again by itself after a week. */
export async function pauseSkirmish(viewer: Viewer, fightId: string, on: boolean) {
  const fight = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (!isMod(viewer)) assertOwner(viewer, fight);
    if (!isLive(fight)) throw new ApiError(409, "There is nothing to pause.");
    if (fight.hours === null) throw new ApiError(409, "There is no clock in this one, so nobody has to hurry.");
    if (on === Boolean(fight.pausedAt)) throw new ApiError(409, on ? "It is paused already." : "It is not paused.");
    const own = fight.ownerId === viewer.id && !isMod(viewer);
    if (on && own && fight.pauses >= SKIRMISH.pauses) throw new ApiError(409, `You have paused this fight ${SKIRMISH.pauses} times already. Ask a moderator if something has come up.`);
    await tx.skirmish.update({
      where: { id: fightId },
      data: on ? { pausedAt: new Date(), timeLeft: Math.max(HOUR, fight.deadline!.getTime() - Date.now()), deadline: null, pauses: { increment: own ? 1 : 0 } } : { pausedAt: null, timeLeft: null, deadline: new Date(Date.now() + (fight.timeLeft ?? fight.hours * HOUR)) },
    });
    return fight;
  });
  await everybody(fight, `${versus(namesOf(fight))} ${on ? "is paused" : "goes on"}`, on ? `For ${SKIRMISH.pauseDays} days at most. The clock stands still.` : "The clock is running again.", viewer.id);
  threadChanged(fight.encounter.threadId);
}

/** Calls it off: one that nobody has begun, or one that a moderator has to end. There is no winner, and nobody is paid. */
export async function callOff(fightId: string, { by, why }: { by?: string; why?: string } = {}) {
  const fight = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (fight.outcome) return null;
    if (isLive(fight)) await without(tx, fight, stopped(assemble(fight, fight.encounter.combatants, await getRanks(tx))), [], false);
    else {
      await tx.skirmish.update({ where: { id: fightId }, data: { outcome: "CANCELLED", how: "called", endedAt: new Date() } });
      await tx.encounter.update({ where: { id: fight.encounterId }, data: { status: "DECLINED" } });
    }
    return fight;
  });
  if (!fight) return false;
  await everybody(fight, `${versus(namesOf(fight))} was called off`, why ?? "There is no winner.", by);
  await settle(fightId);
  threadChanged(fight.encounter.threadId);
  return true;
}
export async function endSkirmish(viewer: Viewer, fightId: string) {
  const fight = await db.skirmish.findUnique({ where: { id: fightId }, select: { ownerId: true, outcome: true, owner: { select: { username: true } }, encounter: { select: { status: true, threadId: true } } } });
  if (!fight || fight.outcome) throw new ApiError(409, "That fight is already over.");
  const lobby = fight.encounter.status === "CHALLENGED";
  if (!isMod(viewer) && !(lobby && fight.ownerId === viewer.id)) throw new ApiError(403, lobby ? `Only ${fight.owner.username} can call this off.` : "Only a moderator can end a fight that has begun. You can always give up your own part in it.");
  if (!(await callOff(fightId, { by: viewer.id }))) throw new ApiError(409, "That fight is already over.");
  if (fight.ownerId !== viewer.id || !lobby) await audit(viewer.id, { targetType: "THREAD", targetId: fight.encounter.threadId, action: "END_FIGHT" });
}

/** A character is leaving play: dropped, rejected, deleted, or their player is banned. The others go on without them. */
export async function leaveSkirmishes(characterIds: string[]) {
  if (characterIds.length === 0) return;
  const seats = await db.skirmishSeat.findMany({ where: { characterId: { in: characterIds }, status: { not: "OUT" }, fight: { outcome: null } }, select: { id: true, fightId: true, characterId: true } });
  for (const seat of seats) {
    const done = await db.$transaction(async (tx) => {
      const fight = await lock(tx, seat.fightId);
      if (!isLive(fight)) return void (await tx.skirmishSeat.deleteMany({ where: { id: seat.id } }));
      const b = assemble(fight, fight.encounter.combatants, await getRanks(tx));
      const { battle, events } = takeOut(b, seat.characterId);
      return without(tx, fight, battle, events, battle.s.side !== b.s.side || battle.s.round !== b.s.round);
    });
    if (done) await tell(done);
  }
  // Nobody is left who could begin it.
  const empty = await db.skirmish.findMany({ where: { id: { in: [...new Set(seats.map((s) => s.fightId))] }, outcome: null, startedAt: null }, select: { id: true, ownerId: true, encounter: { select: { threadId: true } }, seats: { where: { status: "IN" }, select: { userId: true } } } });
  for (const f of empty) {
    if (!f.seats.some((s) => s.userId === f.ownerId)) await callOff(f.id, { why: "Whoever opened it has nobody in it any more." });
    else threadChanged(f.encounter.threadId);
  }
}

// ---- The clock, once a minute

const timeWords = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const [n, unit] = minutes < 90 ? [minutes, "minute"] : [Math.round(minutes / 60), "hour"];
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
};
/** Ends moves that ran out of time, reminds whoever has little left, and tidies up what nobody came back to. */
export async function sweepSkirmishes(now = new Date()) {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const [late, soon, paused, lobbies, unsettled] = await Promise.all([
    db.skirmish.findMany({ where: { outcome: null, pausedAt: null, startedAt: { not: null }, deadline: { lte: now } }, select: { id: true } }),
    db.skirmish.findMany({ where: { outcome: null, pausedAt: null, hours: { not: null }, nudges: { lt: SKIRMISH.reminders.length }, deadline: { gt: now, lte: new Date(now.getTime() + 24 * HOUR) }, encounter: { status: "ACTIVE", thread: { locked: false } } }, include: fightInclude }),
    db.skirmish.findMany({ where: { outcome: null, pausedAt: { lte: ago(SKIRMISH.pauseDays * DAY) } }, select: { id: true, timeLeft: true, hours: true, encounter: { select: { threadId: true } } } }),
    db.skirmish.findMany({ where: { outcome: null, startedAt: null, createdAt: { lte: ago(SKIRMISH.lobbyDays * DAY) } }, select: { id: true } }),
    db.skirmish.findMany({ where: { outcome: { not: null }, settledAt: null }, select: { id: true } }),
  ]);
  const safely = (work: Promise<unknown>) => work.catch((error) => console.error("Skirmishes:", error));
  for (const f of late) await safely(tick(f.id, now));
  for (const fight of soon) {
    const left = fight.deadline!.getTime() - now.getTime();
    const due = SKIRMISH.reminders.filter((share) => left <= fight.hours! * HOUR * share).length;
    if (due <= fight.nudges) continue;
    const { count } = await db.skirmish.updateMany({ where: { id: fight.id, nudges: fight.nudges, deadline: fight.deadline }, data: { nudges: due } });
    if (count === 0) continue;
    await safely(
      (async () => {
        const b = assemble(fight, fight.encounter.combatants, await getRanks());
        const waiting = users(readyOn(b, b.s.side).map((f) => ({ userId: playerIn(fight, f.characterId)! })));
        for (const userId of waiting) await notify(userId, { type: "COMBAT", title: `${timeWords(left)} left to move`, body: `${versus(b.names)} is waiting for ${b.names[b.s.side]}. When the time is up, everybody who has not moved only guards, and the third time in a row they are down.`, href: where(fight.encounter.threadId) });
      })(),
    );
  }
  for (const f of paused) {
    const { count } = await db.skirmish.updateMany({ where: { id: f.id, outcome: null, pausedAt: { not: null } }, data: { pausedAt: null, timeLeft: null, deadline: new Date(now.getTime() + (f.timeLeft ?? (f.hours ?? 24) * HOUR)) } });
    if (count > 0) threadChanged(f.encounter.threadId);
  }
  for (const f of lobbies) await safely(callOff(f.id, { why: `Nobody began it in ${SKIRMISH.lobbyDays} days.` }));
  for (const f of unsettled) await safely(settle(f.id));
}
