import { ApiError } from "../api";
import { fighterData, fighterInclude, toAbilitySpecs, toFighter, takeItem } from "../fighters";
import { pickStats } from "../attributes";
import { threadTurned } from "../comics/count";
import { db, type Tx } from "../db";
import { finishDraft } from "../drafts";
import { getRanks } from "../economy";
import { assertFonts } from "../font-shop";
import { createThread, onPosted, visibleThreads } from "../forum";
import { audit } from "../moderation";
import { notify, threadChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import { getRank, maxEnergy, maxHp, type Rank } from "../stats";
import { assertEffort, noteAllOut } from "../scale/fights";
import { readEffects, type Arena } from "./arena";
import { arenaBy } from "./arenas";
import { bossAnswer, bossMove, bossStep, FRESH, heroMove, plainLog, standing, startBattle, statsIn, stop, timeUp, yetToMove, type Battle, type BossEvent, type BossState, type Hero } from "./engine";
import { BOSS, fileProblems, readFile, TIERS } from "./file";
import { nemesisOf, subjectInclude, subjectOf } from "./nemesis";
import { settle } from "./rewards";
import type { ActInput } from "./schemas";
import type { BossFight, BossJoin, BossOutcome, Prisma } from "../../generated/prisma/client";

/**
 * Boss fights on the server. The rules are in engine.ts, and this is everything around them: who may join, whose turn it
 * is, what the clock does, and one post in the thread for every move.
 */
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
export const LOBBY_DAYS = 14;
export const PAUSE_DAYS = 7;
export const MOST_PAUSES = 2;
/** Nobody comes in to finish off a Nemesis who has less than this left. */
export const LAST_CHANCE = 0.25;

const called = (c: { name: string; alias: string | null }) => c.alias || c.name;
const where = (threadId: string, postId?: string) => `/threads/${threadId}${postId ? `#post-${postId}` : "#fight"}`;
const json = (value: unknown) => value as Prisma.InputJsonValue;
export const readArena = (value: unknown): Arena | null => {
  const a = value as Arena | null;
  return a && { ...a, effects: readEffects(a.effects) };
};
/** How long a side has, in words. */
export const hoursWords = (hours: number) => (hours < 24 ? `${hours} ${hours === 1 ? "hour" : "hours"}` : hours === 24 ? "one day" : `${hours / 24} days`);

// ---- What is saved between two moves

type HeroState = Pick<Hero, "state" | "moved" | "missed" | "helped" | "covering" | "watch" | "revived" | "tally">;
export type Saved = { s: BossState; heroes: Record<string, HeroState>; order: string[]; arriving: string[] };
export const readSaved = (value: unknown) => value as Saved | null;

const fightInclude = {
  owner: { select: { id: true, username: true } },
  roster: { orderBy: { createdAt: "asc" }, include: { character: { select: { id: true, name: true, alias: true } } } },
  watchers: { select: { userId: true } },
  encounter: { include: { thread: { select: { id: true, title: true, locked: true } }, combatants: { include: fighterInclude } } },
} satisfies Prisma.BossFightInclude;
type FightRow = Prisma.BossFightGetPayload<{ include: typeof fightInclude }>;

/** Puts the battle back together from what was saved and from everybody's sheets. */
export function assemble(fight: Pick<BossFight, "file" | "arena" | "state" | "nemesisId">, rows: FightRow["encounter"]["combatants"], ranks: Rank[]): Battle {
  const saved = readSaved(fight.state)!;
  const file = readFile(fight.file);
  const fighter = (id: string) => {
    const row = rows.find((r) => r.characterId === id);
    if (!row) throw new ApiError(409, "Somebody in this fight is gone. Ask a moderator to end it.");
    return toFighter(row, ranks);
  };
  const boss = fighter(fight.nemesisId!);
  const hero = (id: string): Hero => ({ ...fighter(id), ...saved.heroes[id] });
  return { file, arena: readArena(fight.arena), sheet: boss.stats, boss: { ...boss, stats: statsIn(boss.stats, file, saved.s.phase) }, heroes: saved.order.map(hero), arriving: saved.arriving.map(hero), s: saved.s };
}
function pack(b: Battle): Saved {
  const part = ({ state, moved, missed, helped, covering, watch, revived, tally }: Hero): HeroState => ({ state, moved, missed, helped, covering, watch, revived, tally });
  return { s: b.s, order: b.heroes.map((h) => h.characterId), arriving: b.arriving.map((h) => h.characterId), heroes: Object.fromEntries([...b.heroes, ...b.arriving].map((h) => [h.characterId, part(h)])) };
}

const OUTCOME: Record<"HEROES" | "NEMESIS" | "retreat" | "silence" | "called", BossOutcome> = { HEROES: "HEROES", NEMESIS: "NEMESIS", retreat: "RETREAT", silence: "DRAW", called: "CANCELLED" };

/** Saves everybody, starts the next clock when the turn has passed, and closes the fight if this was the end of it. */
async function save(tx: Tx, fight: FightRow, before: BossState | null, b: Battle, pending: BossEvent[]) {
  const rows = new Map(fight.encounter.combatants.map((r) => [r.characterId, r]));
  for (const f of [b.boss, ...b.heroes, ...b.arriving]) {
    const row = rows.get(f.characterId);
    if (row) await tx.combatant.update({ where: { id: row.id }, data: fighterData(f) });
  }
  const { outcome } = b.s;
  const turned = !before || before.side !== b.s.side || before.round !== b.s.round;
  await tx.bossFight.update({
    where: { id: fight.id },
    data: {
      state: json(pack(b)),
      pending: json(pending),
      rounds: b.s.round,
      ...(turned && { deadline: new Date(Date.now() + fight.hours * HOUR), nudged: false }),
      ...(outcome && { outcome: OUTCOME[outcome.winner ?? (outcome.how as "retreat" | "silence" | "called")], how: outcome.how, endedAt: new Date(), deadline: null, pausedAt: null, timeLeft: null }),
    },
  });
  await tx.encounter.update({ where: { id: fight.encounterId }, data: { round: b.s.round, turnCharacterId: outcome || b.s.side === "HEROES" ? null : b.boss.characterId, ...(outcome && { status: "ENDED" }) } });
}

/** Everything about one fight, with its row locked so that two moves at once take turns. */
async function lock(tx: Tx, fightId: string) {
  await tx.$queryRaw`SELECT 1 FROM boss_fights WHERE id = ${fightId}::uuid FOR UPDATE`;
  const fight = await tx.bossFight.findUnique({ where: { id: fightId }, include: fightInclude });
  if (!fight) throw new ApiError(404, "That fight does not exist.");
  return fight;
}
const isLive = (fight: FightRow) => fight.outcome === null && fight.encounter.status === "ACTIVE";

// ---- Telling people

type Told = { fight: FightRow; before: BossState | null; b: Battle; /** Whoever just moved knows already. */ by?: string; events: BossEvent[]; post?: string };
const playerIn = (fight: FightRow, characterId: string) => fight.roster.find((r) => r.characterId === characterId)?.userId;

async function tell({ fight, before, b, by, events, post }: Told) {
  const { thread } = fight.encounter;
  const { s } = b;
  await threadTurned(thread.id);
  threadChanged(thread.id);
  if (s.outcome) return settle(fight.id, by);
  const href = where(thread.id);
  const send = (userId: string | undefined, title: string, body: string) => (userId && userId !== by ? notify(userId, { type: "COMBAT", title, body, href }) : null);
  const news: (Promise<void> | null)[] = [];
  const turned = !before || before.side !== s.side || before.round !== s.round;
  const time = `You have ${hoursWords(fight.hours)}.`;
  if (turned && s.side === "HEROES") {
    const coming = s.telegraph ? `${s.telegraph.ability} is coming. Break it, or guard.` : `Round ${s.round} in "${thread.title}".`;
    for (const h of yetToMove(b)) news.push(send(playerIn(fight, h.characterId), before ? `Your move: ${h.name} against ${b.boss.name}` : `The fight against ${b.boss.name} has begun`, `${coming} ${time}`));
  }
  if (turned && s.side === "NEMESIS") news.push(send(fight.ownerId, before ? `Your turn as ${b.boss.name}` : `${b.boss.name} moves first`, `${before ? "The heroes have moved" : "The fight has begun"} in "${thread.title}". ${time}`));
  else if (s.open && !before?.open && s.points > 0) news.push(send(fight.ownerId, `The heroes are moving against ${b.boss.name}`, `You have ${s.points} legendary ${s.points === 1 ? "point" : "points"} to answer with, before your own turn.`));
  for (const e of events) {
    if (e.type === "down") news.push(send(playerIn(fight, b.heroes.find((h) => h.name === e.who)?.characterId ?? ""), `${e.who} is down`, "One of the others can help them up, once."));
    if (e.type === "left" && e.silent) news.push(send(playerIn(fight, b.heroes.find((h) => h.name === e.who)?.characterId ?? ""), `${e.who} fell back`, "They missed two rounds in a row, so the fight goes on without them."));
    if (e.type === "phase" || e.type === "rage") for (const w of fight.watchers) news.push(notify(w.userId, { type: "COMBAT", title: e.type === "rage" ? `${b.boss.name} is at breaking point` : `${b.boss.name}: ${e.name}`, body: `Round ${s.round} in "${thread.title}".`, href: where(thread.id, post) }));
  }
  await Promise.all(news);
}

// ---- Opening one, and who is in it

export type OpenInput = { title: string; category: string; content: string; join: BossJoin; seats: number; hours: number; themeSongUrl?: string | null; invites: string[] };

/** Opens a boss fight in a thread of its own, with the Nemesis speaking first. It starts once enough heroes are in. */
export async function openFight(viewer: Viewer, input: OpenInput) {
  const mine = await nemesisOf(viewer.id);
  if (!mine) throw new ApiError(400, "Choose your Nemesis first, on the page of one of your characters.");
  const { character, file } = mine;
  if (!file) throw new ApiError(400, `${character.name} needs a threat file first.`);
  if (mine.status !== "APPROVED") throw new ApiError(400, mine.status === "PENDING" ? "A moderator still has to approve the threat file." : "The threat file was sent back. Change it, and send it in again.");
  if (!character.approved) throw new ApiError(409, `${character.name} has to be approved first.`);
  if (mine.problems.length > 0) throw new ApiError(409, `The threat file no longer fits ${character.name}’s sheet. ${mine.problems[0].message}`);
  if (mine.fight) throw new ApiError(409, `${character.name} already has a fight open.`);
  const tier = TIERS[file.tier];
  if (input.seats < BOSS.heroesMin || input.seats > tier.heroes) throw new ApiError(400, `${tier.label === "Elite" ? "An Elite" : "A Boss"} faces ${BOSS.heroesMin} to ${tier.heroes} heroes.`, { seats: `${BOSS.heroesMin} to ${tier.heroes}.` });

  const thread = await createThread(viewer, { title: input.title, category: input.category, content: input.content, characterId: character.id, themeSongUrl: input.themeSongUrl, draft: "new-fight" });
  const arena = await arenaBy(file.arena);
  let fightId: string;
  try {
    const encounter = await db.encounter.create({
      data: { threadId: thread.id, kind: "BOSS", boss: { create: { nemesisId: character.id, nemesisName: character.name, ownerId: viewer.id, tier: file.tier, file: json(file), arena: arena ? json(arena) : undefined, join: input.join, seats: input.seats, hours: input.hours } } },
      select: { boss: { select: { id: true } } },
    });
    fightId = encounter.boss!.id;
  } catch (error) {
    // Two clicks at once: only one of them gets a fight, and the other's thread goes again.
    await db.thread.delete({ where: { id: thread.id } });
    if ((error as { code?: string }).code === "P2002") throw new ApiError(409, `${character.name} already has a fight open.`);
    throw error;
  }
  for (const id of new Set(input.invites)) await invite(viewer, fightId, id).catch((error) => void (error instanceof ApiError || console.error(error)));
  threadChanged(thread.id);
  return { id: fightId, threadId: thread.id, coins: thread.coins };
}

const taken = (fight: FightRow) => fight.roster.filter((r) => r.status === "IN").length;
const free = (fight: FightRow) => {
  if (fight.outcome || fight.encounter.status === "ENDED" || fight.encounter.status === "DECLINED") throw new ApiError(409, "That fight is over.");
  if (fight.encounter.thread.locked) throw new ApiError(409, "This thread is locked.");
  if (taken(fight) >= fight.seats) throw new ApiError(409, `All ${fight.seats} places are taken.`);
  if (!isLive(fight)) return;
  const boss = fight.encounter.combatants.find((c) => c.characterId === fight.nemesisId);
  if (boss && boss.hp < boss.maxHp * LAST_CHANCE) throw new ApiError(409, `${fight.nemesisName} is nearly beaten, so nobody else can come in now.`);
};

/** A place for one of the viewer's characters: at once, or once the Nemesis's player says yes, depending on who may join. */
export async function joinFight(viewer: Viewer, fightId: string, characterId: string) {
  const { fight, status, name } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (!(await tx.thread.count({ where: { id: fight.encounter.threadId, ...visibleThreads(viewer) } }))) throw new ApiError(404, "That fight does not exist.");
    if (fight.ownerId === viewer.id) throw new ApiError(400, `You play ${fight.nemesisName} in this one, so you cannot stand against them as well.`);
    const c = await tx.character.findUnique({ where: { id: characterId }, include: { stats: true, abilities: true } });
    if (!c || (c.userId !== viewer.id && !c.isSystemNpc)) throw new ApiError(404, "Choose one of your characters.");
    if (c.isNpc) throw new ApiError(400, "NPCs cannot join a boss fight. Bring one of the characters you play.");
    if (!c.approved || !c.stats) throw new ApiError(409, `${called(c)} is not approved for play yet.`);
    const mine = fight.roster.filter((r) => r.userId === viewer.id);
    if (mine.some((r) => r.status === "OUT" && fight.encounter.status === "ACTIVE")) throw new ApiError(409, "You have left this fight already.");
    const seat = mine.find((r) => r.status === "IN" || r.status === "ASKED");
    if (seat) throw new ApiError(409, `${called(seat.character)} ${seat.status === "IN" ? "is in this fight already" : "is waiting for an answer already"}. Everybody brings one character.`);
    free(fight);
    const invited = mine.some((r) => r.status === "INVITED");
    if (fight.join === "INVITE" && !invited) throw new ApiError(403, `This fight is by invitation. Ask ${fight.owner.username} for one.`);
    const status = fight.join === "APPROVAL" && !invited ? ("ASKED" as const) : ("IN" as const);
    await tx.bossSeat.deleteMany({ where: { fightId, userId: viewer.id, status: { in: ["INVITED", "OUT"] } } });
    await tx.bossSeat.create({ data: { fightId, characterId, userId: viewer.id, status } });
    if (status === "IN" && isLive(fight)) await arrive(tx, fight, characterId, viewer.id);
    return { fight, status, name: called(c) };
  });
  const { thread } = fight.encounter;
  await notify(fight.ownerId, {
    type: "COMBAT",
    title: status === "ASKED" ? `${name} wants to stand against ${fight.nemesisName}` : `${name} stands against ${fight.nemesisName}`,
    body: status === "ASKED" ? "Let them in, or turn them away." : isLive(fight) ? "They come in with the next round." : taken(fight) + 1 >= BOSS.heroesMin ? `That makes ${taken(fight) + 1}. You can begin whenever you like.` : "One more, and you can begin.",
    href: where(thread.id),
  });
  threadChanged(thread.id);
  return { status };
}

/** Somebody who comes in while the fight is going on is part of it from the next round. */
async function arrive(tx: Tx, fight: FightRow, characterId: string, userId: string) {
  const ranks = await getRanks(tx);
  await tx.combatant.create({ data: { encounterId: fight.encounterId, playedById: userId, challenger: true, ...(await vitals(tx, characterId, ranks)) } });
  const saved = readSaved(fight.state)!;
  await tx.bossFight.update({ where: { id: fight.id }, data: { state: json({ ...saved, arriving: [...saved.arriving, characterId], heroes: { ...saved.heroes, [characterId]: FRESH } }) } });
}
async function vitals(tx: Tx, characterId: string, ranks: Rank[]) {
  const [sheet, abilities] = await Promise.all([tx.characterStats.findUniqueOrThrow({ where: { characterId } }), tx.ability.findMany({ where: { characterId } })]);
  const stats = pickStats(sheet);
  const [hp, energy] = [maxHp(stats, getRank(sheet.total, ranks)), maxEnergy(stats, toAbilitySpecs(abilities))];
  return { characterId, hp, maxHp: hp, energy, maxEnergy: energy, scale: sheet.scale };
}

const assertOwner = (viewer: Viewer, fight: FightRow) => {
  if (fight.ownerId !== viewer.id) throw new ApiError(403, `Only whoever plays ${fight.nemesisName} can do that.`);
};

export async function invite(viewer: Viewer, fightId: string, characterId: string) {
  const { fight, to } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    assertOwner(viewer, fight);
    free(fight);
    const c = await tx.character.findFirst({ where: { id: characterId, approved: true, isNpc: false } });
    if (!c) throw new ApiError(404, "That character is not available.");
    if (c.userId === viewer.id) throw new ApiError(400, "You cannot stand against your own Nemesis.");
    const seat = fight.roster.find((r) => r.userId === c.userId && r.status !== "OUT");
    if (seat) throw new ApiError(409, seat.status === "INVITED" ? `Their player has been invited already, for ${called(seat.character)}.` : `Their player is there already, with ${called(seat.character)}.`);
    await tx.bossSeat.deleteMany({ where: { fightId, characterId, status: "OUT" } });
    await tx.bossSeat.create({ data: { fightId, characterId, userId: c.userId, status: "INVITED" } });
    return { fight, to: c };
  });
  await notify(to.userId, { type: "COMBAT", title: `${fight.nemesisName} is calling ${called(to)} out`, body: `${viewer.username} wants them in "${fight.encounter.thread.title}". Read the threat file before you answer.`, href: where(fight.encounter.threadId) });
  threadChanged(fight.encounter.threadId);
}

/** The Nemesis's player lets somebody in, or takes them off the list again while it has not begun. */
export async function answerSeat(viewer: Viewer, fightId: string, input: { action: "accept" | "remove"; seatId: string }) {
  const { fight, seat } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    assertOwner(viewer, fight);
    const seat = fight.roster.find((r) => r.id === input.seatId);
    if (!seat || seat.status === "OUT") throw new ApiError(409, "They are not on the list any more.");
    if (input.action === "accept") {
      if (seat.status !== "ASKED") throw new ApiError(409, "They are not waiting for an answer.");
      free(fight);
      if (!(await tx.character.count({ where: { id: seat.characterId, approved: true } }))) throw new ApiError(409, `${called(seat.character)} is not in play any more.`);
      await tx.bossSeat.update({ where: { id: seat.id }, data: { status: "IN" } });
      if (isLive(fight)) await arrive(tx, fight, seat.characterId, seat.userId);
    } else {
      if (seat.status === "IN" && isLive(fight)) throw new ApiError(409, "Nobody can be sent away once the fight has begun.");
      await tx.bossSeat.delete({ where: { id: seat.id } });
    }
    return { fight, seat };
  });
  const { thread } = fight.encounter;
  const name = called(seat.character);
  if (input.action === "accept") await notify(seat.userId, { type: "COMBAT", title: `${name} stands against ${fight.nemesisName}`, body: isLive(fight) ? "They come in with the next round." : `It begins when ${fight.owner.username} is ready.`, href: where(thread.id) });
  else if (seat.status !== "INVITED") await notify(seat.userId, { type: "COMBAT", title: `No place for ${name} this time`, body: `The fight against ${fight.nemesisName} goes ahead without them.`, href: where(thread.id) });
  threadChanged(thread.id);
}

/** Gives up a place, an invitation or a question, before it begins. In the middle of a fight, leaving is a move. */
export async function leaveLobby(viewer: Viewer, fightId: string) {
  const { fight, seat } = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    const seat = fight.roster.find((r) => r.userId === viewer.id && r.status !== "OUT");
    if (!seat) throw new ApiError(409, "You are not on the list.");
    if (seat.status === "IN" && isLive(fight)) throw new ApiError(409, "The fight has begun. Leaving it is a move, on the panel.");
    await tx.bossSeat.delete({ where: { id: seat.id } });
    return { fight, seat };
  });
  if (seat.status !== "ASKED") await notify(fight.ownerId, { type: "COMBAT", title: seat.status === "INVITED" ? `${called(seat.character)} turned you down` : `${called(seat.character)} backed out`, body: fight.encounter.thread.title, href: where(fight.encounter.threadId) });
  threadChanged(fight.encounter.threadId);
}

export async function watch(viewer: Viewer, fightId: string, on: boolean) {
  const fight = await db.bossFight.findFirst({ where: { id: fightId, encounter: { thread: visibleThreads(viewer) } }, select: { ownerId: true, outcome: true, encounter: { select: { threadId: true } } } });
  if (!fight) throw new ApiError(404, "That fight does not exist.");
  if (on && fight.outcome) throw new ApiError(409, "That fight is over.");
  if (on) await db.bossWatch.createMany({ data: [{ fightId, userId: viewer.id }], skipDuplicates: true });
  else await db.bossWatch.deleteMany({ where: { fightId, userId: viewer.id } });
  threadChanged(fight.encounter.threadId);
  return { watching: on };
}

// ---- The fight itself

/** Begins it, with everybody who is in. Whoever was only invited or waiting can still come in later. */
export async function startFight(viewer: Viewer, fightId: string) {
  const done = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    assertOwner(viewer, fight);
    if (fight.outcome || fight.encounter.status !== "CHALLENGED") throw new ApiError(409, "That fight has begun already, or it is over.");
    if (fight.encounter.thread.locked) throw new ApiError(409, "This thread is locked.");
    const heroes = fight.roster.filter((r) => r.status === "IN");
    if (heroes.length < BOSS.heroesMin) throw new ApiError(400, `It takes at least ${BOSS.heroesMin} heroes. For one against one, use a challenge instead.`);
    const ready = await tx.character.findMany({ where: { id: { in: [fight.nemesisId!, ...heroes.map((h) => h.characterId)] }, approved: true, stats: { isNot: null } }, select: { id: true } });
    const gone = heroes.find((h) => !ready.some((r) => r.id === h.characterId));
    if (gone) throw new ApiError(409, `${called(gone.character)} is not approved for play right now. Take them off the list, or wait for a moderator.`);
    if (!ready.some((r) => r.id === fight.nemesisId)) throw new ApiError(409, `${fight.nemesisName} is not approved for play right now.`);

    const ranks = await getRanks(tx);
    for (const r of [{ characterId: fight.nemesisId!, userId: fight.ownerId }, ...heroes]) await tx.combatant.create({ data: { encounterId: fight.encounterId, playedById: r.userId, challenger: r.characterId !== fight.nemesisId, ...(await vitals(tx, r.characterId, ranks)) } });
    const rows = await tx.combatant.findMany({ where: { encounterId: fight.encounterId }, include: fighterInclude });
    const fighter = (id: string) => toFighter(rows.find((r) => r.characterId === id)!, ranks);
    const file = readFile(fight.file);
    // Their sheet may have changed since this was opened.
    const [problem] = fileProblems(file, subjectOf(await tx.character.findUniqueOrThrow({ where: { id: fight.nemesisId! }, include: subjectInclude })));
    if (problem) throw new ApiError(409, `The threat file no longer fits ${fight.nemesisName}’s sheet. ${problem.message} Call this off, put the file right, and open it again.`);
    const { battle, events } = startBattle(file, readArena(fight.arena), fighter(fight.nemesisId!), heroes.map((h) => fighter(h.characterId)));
    const live = { ...fight, encounter: { ...fight.encounter, combatants: rows } };
    await save(tx, live, null, battle, []);
    await tx.encounter.update({ where: { id: fight.encounterId }, data: { status: "ACTIVE" } });
    await tx.bossFight.update({ where: { id: fightId }, data: { startedAt: new Date() } });
    const log = plainLog(fight.encounterId, battle, "start", events);
    const post = await tx.post.create({ data: { threadId: fight.encounter.threadId, authorId: viewer.id, characterId: fight.nemesisId, kind: "COMBAT", content: file.intro, combatLog: json(log), moderationStatus: "APPROVED" } });
    await tx.thread.update({ where: { id: fight.encounter.threadId }, data: { lastPostAt: new Date() } });
    return { fight: live, b: battle, events, post: post.id };
  });
  await tell({ ...done, before: null, by: viewer.id });
  for (const w of done.fight.watchers) await notify(w.userId, { type: "COMBAT", title: `The fight against ${done.fight.nemesisName} has begun`, body: done.fight.encounter.thread.title, href: where(done.fight.encounter.threadId, done.post) });
  return { postId: done.post };
}

/** One move by anybody: plays it, saves everybody, and posts the log to the thread with what they wrote. */
export async function act(viewer: Viewer, fightId: string, input: ActInput) {
  await assertFonts(viewer.id, input.narration);
  const how = ("how" in input && input.how) || {};
  assertEffort(how, input.narration);
  // Whatever the clock has decided in the meantime comes first.
  await tick(fightId);
  const done = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (!isLive(fight)) throw new ApiError(409, fight.outcome ? "That fight is over." : "The fight has not begun yet.");
    if (fight.encounter.thread.locked) throw new ApiError(409, "This thread is locked.");
    if (fight.pausedAt) throw new ApiError(409, "The fight is paused.");
    const b = assemble(fight, fight.encounter.combatants, await getRanks(tx));
    if (input.as === "hero") {
      if (playerIn(fight, input.characterId) !== viewer.id) throw new ApiError(403, "You can only move your own character.");
    } else assertOwner(viewer, fight);
    if (input.round !== b.s.round || input.side !== b.s.side) throw new ApiError(409, "The fight has moved on since you looked. What you wrote is still here, so look again and choose your move.");

    const id = fight.encounterId;
    const move = async () => {
      if (input.as === "hero") {
        const { action } = input;
        return heroMove(id, b, input.characterId, action.type === "item" ? { ...(await takeItem(tx, viewer.id, action.itemId)), on: action.on } : action, how);
      }
      if (input.as === "legendary") return bossAnswer(id, b, input.action, how);
      if (input.as === "phase") return bossStep(id, b);
      if (input.as === "nemesis") return bossMove(id, b, input.action, how);
      if (b.s.side !== "NEMESIS") throw new ApiError(409, `${b.boss.name} can only slip away on their own turn.`);
      const battle = stop(b, "retreat");
      return { battle, log: plainLog(id, battle, "retreat") };
    };
    const { battle, log } = await move();
    log.before = fight.pending as unknown as BossEvent[];
    await save(tx, fight, b.s, battle, []);
    const characterId = input.as === "hero" ? input.characterId : fight.nemesisId;
    if (input.as === "hero" && input.action.type === "leave") await tx.bossSeat.updateMany({ where: { fightId, characterId: input.characterId }, data: { status: "OUT" } });
    const post = await tx.post.create({ data: { threadId: fight.encounter.threadId, authorId: viewer.id, characterId, kind: "COMBAT", content: input.narration, combatLog: json(log), moderationStatus: "APPROVED" } });
    await tx.thread.update({ where: { id: fight.encounter.threadId }, data: { lastPostAt: new Date() } });
    return { fight, before: b.s, b: battle, log, post: post.id };
  });
  if (input.narration) await finishDraft(viewer.id, `fight:${done.fight.encounterId}`);
  const coins = input.narration ? await onPosted(done.post) : 0;
  await tell({ ...done, by: viewer.id, events: done.log.events });
  if (done.log.actor) await noteAllOut(viewer, { encounterId: done.fight.encounterId, threadId: done.fight.encounter.threadId, since: done.fight.startedAt ?? done.fight.createdAt }, done.log.actor, (done.log.hits ?? []).map((h) => ({ on: h.target.name, log: h.attack })));
  return { postId: done.post, coins, log: done.log };
}

/** Nobody's move ended it, so the thread gets a last post to say how it did. */
async function closing(tx: Tx, fight: FightRow, b: Battle, events: BossEvent[]) {
  await tx.post.create({ data: { threadId: fight.encounter.threadId, authorId: fight.ownerId, characterId: fight.nemesisId, kind: "COMBAT", content: "", combatLog: json(plainLog(fight.encounterId, b, "end", events)), moderationStatus: "APPROVED" } });
  await tx.thread.update({ where: { id: fight.encounter.threadId }, data: { lastPostAt: new Date() } });
}

/** Guards for whoever let the clock run out, and passes the turn on. */
export async function tick(fightId: string, now = new Date()) {
  const due = await db.bossFight.count({ where: { id: fightId, outcome: null, pausedAt: null, deadline: { lte: now } } });
  if (!due) return false;
  const done = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (!isLive(fight) || fight.pausedAt || !fight.deadline || fight.deadline > now) return null;
    // A moderator has closed the thread for now. Nobody loses a turn over that.
    if (fight.encounter.thread.locked) return void (await tx.bossFight.update({ where: { id: fightId }, data: { deadline: new Date(now.getTime() + fight.hours * HOUR), nudged: false } }));
    const b = assemble(fight, fight.encounter.combatants, await getRanks(tx));
    const { battle, events } = timeUp(b);
    const pending = [...(fight.pending as unknown as BossEvent[]), ...events];
    await save(tx, fight, b.s, battle, battle.s.outcome ? [] : pending);
    if (battle.s.outcome) await closing(tx, fight, battle, pending);
    const left = battle.heroes.filter((h) => h.state === "OUT").map((h) => h.characterId);
    await tx.bossSeat.updateMany({ where: { fightId, characterId: { in: left } }, data: { status: "OUT" } });
    return { fight, before: b.s, b: battle, events };
  });
  if (done) await tell(done);
  return Boolean(done);
}

/** The Nemesis's player can stop the clock twice in a fight, and staff whenever they need to. It starts again by itself after a week. */
export async function pauseFight(viewer: Viewer, fightId: string, on: boolean) {
  const fight = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (!isMod(viewer)) assertOwner(viewer, fight);
    if (!isLive(fight)) throw new ApiError(409, "There is nothing to pause.");
    if (on === Boolean(fight.pausedAt)) throw new ApiError(409, on ? "It is paused already." : "It is not paused.");
    const own = fight.ownerId === viewer.id && !isMod(viewer);
    if (on && own && fight.pauses >= MOST_PAUSES) throw new ApiError(409, `You have paused this fight ${MOST_PAUSES} times already. Ask a moderator if something has come up.`);
    await tx.bossFight.update({
      where: { id: fightId },
      data: on ? { pausedAt: new Date(), timeLeft: Math.max(HOUR, fight.deadline!.getTime() - Date.now()), deadline: null, pauses: { increment: own ? 1 : 0 } } : { pausedAt: null, timeLeft: null, deadline: new Date(Date.now() + (fight.timeLeft ?? fight.hours * HOUR)) },
    });
    return fight;
  });
  await everybody(fight, on ? `The fight against ${fight.nemesisName} is paused` : `The fight against ${fight.nemesisName} goes on`, on ? `For ${PAUSE_DAYS} days at most. The clock stands still.` : "The clock is running again.", viewer.id);
  threadChanged(fight.encounter.threadId);
}
const everybody = (fight: FightRow, title: string, body: string, except?: string) =>
  Promise.all([...new Set([fight.ownerId, ...fight.roster.filter((r) => r.status === "IN" || r.status === "ASKED").map((r) => r.userId)])].filter((id) => id !== except).map((id) => notify(id, { type: "COMBAT", title, body, href: where(fight.encounter.threadId) })));

/** Calls it off: a fight nobody has started, or one that a moderator has to end. There is no winner, and nobody is paid. */
export async function callOff(fightId: string, { by, why, quiet }: { by?: string; why?: string; quiet?: boolean } = {}) {
  const fight = await db.$transaction(async (tx) => {
    const fight = await lock(tx, fightId);
    if (fight.outcome) return null;
    if (isLive(fight)) {
      const b = stop(assemble(fight, fight.encounter.combatants, await getRanks(tx)), "called");
      await save(tx, fight, readSaved(fight.state)!.s, b, []);
      await closing(tx, fight, b, fight.pending as unknown as BossEvent[]);
    }
    else {
      await tx.bossFight.update({ where: { id: fightId }, data: { outcome: "CANCELLED", how: "called", endedAt: new Date() } });
      await tx.encounter.update({ where: { id: fight.encounterId }, data: { status: "DECLINED" } });
    }
    return fight;
  });
  if (!fight) return false;
  if (!quiet) await everybody(fight, `The fight against ${fight.nemesisName} was called off`, why ?? "There is no winner.", by);
  await settle(fightId);
  threadChanged(fight.encounter.threadId);
  return true;
}
export async function endBossFight(viewer: Viewer, fightId: string) {
  const fight = await db.bossFight.findUnique({ where: { id: fightId }, select: { ownerId: true, outcome: true, nemesisName: true, encounter: { select: { status: true, threadId: true } } } });
  if (!fight || fight.outcome) throw new ApiError(409, "That fight is already over.");
  const lobby = fight.encounter.status === "CHALLENGED";
  if (!isMod(viewer) && !(lobby && fight.ownerId === viewer.id)) throw new ApiError(403, lobby ? `Only whoever plays ${fight.nemesisName} can call this off.` : "Only a moderator can end a fight that has begun.");
  if (!(await callOff(fightId, { by: viewer.id }))) throw new ApiError(409, "That fight is already over.");
  if (fight.ownerId !== viewer.id || !lobby) await audit(viewer.id, { targetType: "THREAD", targetId: fight.encounter.threadId, action: "END_FIGHT" });
}

/**
 * A character is leaving play: dropped, rejected, deleted, or their player is banned. A Nemesis takes their fight with
 * them. A hero falls back, and the others go on.
 */
export async function leaveBossFights(characterIds: string[], { stays = false }: { /** They are still their player's Nemesis afterwards. */ stays?: boolean } = {}) {
  if (characterIds.length === 0) return;
  const [led, seats] = await Promise.all([
    db.bossFight.findMany({ where: { nemesisId: { in: characterIds }, outcome: null }, select: { id: true } }),
    db.bossSeat.findMany({ where: { characterId: { in: characterIds }, status: { not: "OUT" }, fight: { outcome: null } }, select: { id: true, fightId: true, characterId: true } }),
  ]);
  if (!stays) await db.character.updateMany({ where: { id: { in: characterIds }, isNemesis: true }, data: { isNemesis: false } });
  for (const f of led) await callOff(f.id, { why: "The Nemesis is no longer in play." });
  for (const seat of seats) {
    const done = await db.$transaction(async (tx) => {
      const fight = await lock(tx, seat.fightId);
      if (!isLive(fight)) return void (await tx.bossSeat.deleteMany({ where: { id: seat.id } }));
      await tx.bossSeat.update({ where: { id: seat.id }, data: { status: "OUT" } });
      const b = assemble(fight, fight.encounter.combatants, await getRanks(tx));
      const waiting = b.arriving.some((h) => h.characterId === seat.characterId);
      if (waiting || !standing(b).some((h) => h.characterId === seat.characterId)) {
        const next: Battle = { ...b, arriving: b.arriving.filter((h) => h.characterId !== seat.characterId), heroes: b.heroes.map((h) => (h.characterId === seat.characterId ? { ...h, state: "OUT" as const } : h)) };
        return void (await save(tx, fight, b.s, next, fight.pending as unknown as BossEvent[]));
      }
      const { battle, log } = heroMove(fight.encounterId, b, seat.characterId, { type: "leave" });
      const pending = [...(fight.pending as unknown as BossEvent[]), ...log.events];
      await save(tx, fight, b.s, battle, battle.s.outcome ? [] : pending);
      if (battle.s.outcome) await closing(tx, fight, battle, pending);
      return { fight, before: b.s, b: battle, events: log.events };
    });
    if (done) await tell(done);
  }
}

// ---- The clock, once a minute

/** Ends turns that ran out, reminds whoever has little time left, and tidies up what nobody came back to. */
export async function sweepFights(now = new Date()) {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const [late, soon, paused, lobbies, unsettled] = await Promise.all([
    db.bossFight.findMany({ where: { outcome: null, pausedAt: null, deadline: { lte: now } }, select: { id: true } }),
    db.bossFight.findMany({ where: { outcome: null, pausedAt: null, nudged: false, deadline: { gt: now, lte: new Date(now.getTime() + 18 * HOUR) }, encounter: { status: "ACTIVE", thread: { locked: false } } }, include: fightInclude }),
    db.bossFight.findMany({ where: { outcome: null, pausedAt: { lte: ago(PAUSE_DAYS * DAY) } }, select: { id: true, timeLeft: true, hours: true, encounter: { select: { threadId: true } } } }),
    db.bossFight.findMany({ where: { outcome: null, startedAt: null, createdAt: { lte: ago(LOBBY_DAYS * DAY) } }, select: { id: true } }),
    db.bossFight.findMany({ where: { outcome: { not: null }, settledAt: null }, select: { id: true } }),
  ]);
  const safely = (work: Promise<unknown>) => work.catch((error) => console.error("Boss fights:", error));
  for (const f of late) await safely(tick(f.id, now));
  for (const fight of soon) {
    // With a quarter of the time left. An hour is short enough without it.
    const left = fight.deadline!.getTime() - now.getTime();
    if (fight.hours < 6 || left > (fight.hours * HOUR) / 4) continue;
    const { count } = await db.bossFight.updateMany({ where: { id: fight.id, nudged: false }, data: { nudged: true } });
    if (count === 0) continue;
    const b = assemble(fight, fight.encounter.combatants, await getRanks());
    const waiting = b.s.side === "NEMESIS" ? [fight.ownerId] : yetToMove(b).flatMap((h) => playerIn(fight, h.characterId) ?? []);
    const hours = Math.max(1, Math.round(left / HOUR));
    for (const userId of waiting) await notify(userId, { type: "COMBAT", title: `${hours} ${hours === 1 ? "hour" : "hours"} left to move`, body: `Otherwise ${b.s.side === "NEMESIS" ? `${b.boss.name} guards, and the turn passes` : "your character guards this round"}. Somebody who misses two in a row is out.`, href: where(fight.encounter.threadId) });
  }
  for (const f of paused) {
    const { count } = await db.bossFight.updateMany({ where: { id: f.id, outcome: null, pausedAt: { not: null } }, data: { pausedAt: null, timeLeft: null, deadline: new Date(now.getTime() + (f.timeLeft ?? f.hours * HOUR)) } });
    if (count > 0) threadChanged(f.encounter.threadId);
  }
  for (const f of lobbies) await safely(callOff(f.id, { why: `Nobody began it in ${LOBBY_DAYS} days.` }));
  for (const f of unsettled) await safely(settle(f.id));
}
