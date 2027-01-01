import { db } from "../db";
import { getRanks } from "../economy";
import { fighterInclude, toAbilitySpecs } from "../fighters";
import { visibleThreads } from "../forum";
import { isMod, type Viewer } from "../roles";
import { ATTRIBUTE_KEYS, pickStats } from "../attributes";
import type { Fighter } from "../combat-engine";
import { powersOf } from "../powers";
import { getRank, maxEnergy, maxHp, type Rank } from "../stats";
import { ON_SHOW } from "../npcs/filters";
import { trustedWithNpcs } from "../npcs/cast";
import { assemble, LAST_CHANCE, MOST_PAUSES, readArena } from "./fights";
import { arenaBy } from "./arenas";
import { cluesBy, type Battle } from "./engine";
import { mismatch, toolsAgainst, type Mismatch, type Tool } from "../scale/match";
import { isRestraint } from "../scale/rules";
import { BOSS, openFile, readFile, type OpenFile, type TierKey } from "./file";
import { reading, sparring } from "./forecast";
import { subjectInclude } from "./nemesis";
import type { ReadingKey } from "./words";
import type { BossJoin, BossOutcome, Prisma } from "../../generated/prisma/client";

/** Boss fights, read for the pages. */
const called = (c: { name: string; alias: string | null }) => c.alias || c.name;
const person = { select: { id: true, name: true, alias: true, portraitUrl: true, droppedAt: true } } as const;

/** Somebody at full strength, straight from their sheet. */
export function fresh(c: Prisma.CharacterGetPayload<{ include: typeof subjectInclude & { immunities: true } }>, ranks: Rank[]): Fighter | null {
  if (!c.stats) return null;
  const stats = pickStats(c.stats);
  const abilities = toAbilitySpecs(c.abilities);
  const rank = getRank(c.stats.total, ranks);
  const [hp, energy] = [maxHp(stats, rank), maxEnergy(stats, abilities)];
  return { characterId: c.id, name: called(c), stats, rank, abilities, hp, maxHp: hp, energy, maxEnergy: energy, defending: false, cooldowns: {}, statuses: [], scale: c.stats.scale, restraint: isRestraint(c.restraint) ? c.restraint : null, ...powersOf(c) };
}

/** What everybody may read. What is still to come stays a surprise, and the answer to a riddle never leaves the server. */
export function shownFile(value: unknown, phase: number, all: boolean): OpenFile {
  const file = openFile(readFile(value));
  return { ...file, defeat: all ? file.defeat : "", phases: file.phases.map((p, i) => (all || i <= phase ? p : { ...p, words: "" })) };
}

/** The boss fight in a thread, or null. */
export async function getBossFight(threadId: string, viewer: Viewer | null) {
  const f = await db.bossFight.findFirst({
    where: { encounter: { threadId } },
    include: {
      owner: { select: { id: true, username: true } },
      nemesis: { select: { ...person.select, isNpc: true, nemesisWins: true, nemesisLosses: true } },
      roster: { orderBy: { createdAt: "asc" }, include: { character: person, user: { select: { username: true } } } },
      _count: { select: { watchers: true } },
      watchers: { where: { userId: viewer?.id ?? "00000000-0000-0000-0000-000000000000" }, select: { userId: true } },
      encounter: { select: { id: true, status: true, combatants: { include: fighterInclude } } },
    },
  });
  if (!f) return null;
  const owner = viewer?.id === f.ownerId;
  const mod = isMod(viewer);
  const over = f.outcome !== null;
  const ranks = await getRanks();
  let battle: Battle | null = null;
  // Once they are erased there is nothing left to put together, and the posts still tell the story.
  if (f.state && f.nemesisId && f.encounter.combatants.some((c) => c.characterId === f.nemesisId)) {
    const b = assemble(f, f.encounter.combatants, ranks);
    battle = { ...b, file: shownFile(f.file, b.s.phase, owner || mod || over) };
  }
  const file = shownFile(f.file, battle?.s.phase ?? 0, owner || mod || over);
  const seats = f.roster.map((r) => ({ id: r.id, status: r.status, userId: r.userId, player: r.user.username, characterId: r.characterId, name: called(r.character), portraitUrl: r.character.portraitUrl, score: r.score, coins: r.coins, mvp: r.mvp }));
  const lobby = f.encounter.status === "CHALLENGED" && !over;
  const boss = battle?.boss;
  const arena = readArena(f.arena);

  // How it would go with whoever is in so far.
  let forecast: ReadingKey | null = null;
  let hp: { boss: number } | null = null;
  let sizes: { match: Mismatch; tools: Tool[] } | null = null;
  if (lobby && f.nemesisId) {
    const sheets = await db.character.findMany({ where: { id: { in: [f.nemesisId, ...f.roster.filter((r) => r.status === "IN").map((r) => r.characterId)] } }, include: { ...subjectInclude, immunities: { where: { status: "ACTIVE" } } } });
    const them = sheets.find((c) => c.id === f.nemesisId);
    const [nemesis, heroes] = [them && fresh(them, ranks), sheets.filter((c) => c.id !== f.nemesisId).flatMap((c) => fresh(c, ranks) ?? [])];
    if (nemesis && heroes.length >= BOSS.heroesMin) forecast = reading(readFile(f.file), arena, nemesis, heroes);
    if (nemesis) hp = { boss: nemesis.maxHp };
    // A boss who is smaller than a hero counts as their equal, so only the other way round is worth a word.
    const match = nemesis && mismatch([{ name: nemesis.name, scale: nemesis.scale! }], heroes.map((h) => ({ name: h.name, scale: h.scale! })));
    if (nemesis && match && match.big.name === nemesis.name) sizes = { match, tools: heroes.flatMap((h) => toolsAgainst(h, nemesis)) };
  }
  const riddle = readFile(f.file).ways.find((w) => w.how === "riddle");
  const mine = seats.find((s) => s.userId === viewer?.id && s.status !== "OUT") ?? null;
  const left = seats.some((s) => s.userId === viewer?.id && s.status === "OUT");
  const open = !over && (lobby || Boolean(boss && boss.hp >= boss.maxHp * LAST_CHANCE)) && seats.filter((s) => s.status === "IN").length < f.seats;
  const bring = viewer && !owner && open && (!mine || mine.status === "INVITED") && !(left && !lobby) && (f.join !== "INVITE" || mine) ? await db.character.findMany({ where: { userId: viewer.id, approved: true, isNpc: false }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, alias: true, portraitUrl: true } }) : [];
  const packs = viewer && battle && !over && mine?.status === "IN" ? await db.inventory.findMany({ where: { userId: viewer.id, quantity: { gt: 0 }, item: { type: "CONSUMABLE" } }, select: { itemId: true, quantity: true, item: { select: { name: true, value: true } } } }) : [];
  return {
    id: f.id,
    threadId,
    encounterId: f.encounterId,
    stage: over ? ("OVER" as const) : lobby ? ("LOBBY" as const) : ("LIVE" as const),
    tier: f.tier as TierKey,
    nemesis: { id: f.nemesis && !f.nemesis.droppedAt ? f.nemesis.id : null, name: f.nemesisName, portraitUrl: f.nemesis?.portraitUrl ?? null, wins: f.nemesis?.nemesisWins ?? 0, losses: f.nemesis?.nemesisLosses ?? 0 },
    owner: f.owner,
    file,
    arena,
    join: f.join as BossJoin,
    seats: f.seats,
    hours: f.hours,
    deadline: f.deadline?.toISOString() ?? null,
    pausedAt: f.pausedAt?.toISOString() ?? null,
    timeLeft: f.timeLeft,
    pausesLeft: Math.max(0, MOST_PAUSES - f.pauses),
    outcome: f.outcome as BossOutcome | null,
    how: f.how,
    rounds: f.rounds,
    ownerCoins: f.coins,
    settled: Boolean(f.settledAt),
    eventId: f.eventId,
    roster: seats,
    battle,
    forecast,
    /** Who they are up against, when the Nemesis is a whole step bigger than every hero so far. */
    sizes,
    /** Clues to the riddle that are out by now. */
    clues: battle && riddle?.how === "riddle" ? riddle.clues.filter(Boolean).slice(0, cluesBy(battle.s.round, riddle.clues.filter(Boolean).length)) : [],
    /** Somebody could still come in. */
    open,
    /** What they have in a duel. The fight makes more of it: see bossHp(). */
    baseHp: hp?.boss ?? null,
    watchers: f._count.watchers,
    watching: f.watchers.length > 0,
    me: { owner, mod, seat: mine, bring: bring.map((c) => ({ id: c.id, name: called(c), portraitUrl: c.portraitUrl })), packs: packs.map((p) => ({ id: p.itemId, name: p.item.name, heal: p.item.value, quantity: p.quantity })) },
  };
}
export type BossFightView = NonNullable<Awaited<ReturnType<typeof getBossFight>>>;

const PER_PAGE = 20;
const row = {
  id: true,
  tier: true,
  nemesisName: true,
  seats: true,
  hours: true,
  join: true,
  outcome: true,
  how: true,
  rounds: true,
  deadline: true,
  pausedAt: true,
  state: true,
  arena: true,
  createdAt: true,
  startedAt: true,
  endedAt: true,
  owner: { select: { id: true, username: true } },
  nemesis: person,
  roster: { where: { status: { in: ["IN", "OUT"] } }, orderBy: { createdAt: "asc" }, select: { status: true, mvp: true, score: true, character: person } },
  encounter: { select: { status: true, threadId: true, combatants: { select: { characterId: true, hp: true, maxHp: true } }, thread: { select: { title: true } } } },
} satisfies Prisma.BossFightSelect;
type Row = Prisma.BossFightGetPayload<{ select: typeof row }>;
const show = (f: Row) => {
  const s = (f.state as { s?: { phase: number; round: number; raging: boolean } } | null)?.s ?? null;
  const them = f.encounter.combatants.find((c) => c.characterId === f.nemesis?.id);
  return {
    id: f.id,
    threadId: f.encounter.threadId,
    title: f.encounter.thread.title,
    tier: f.tier as TierKey,
    stage: f.outcome ? ("OVER" as const) : f.encounter.status === "CHALLENGED" ? ("LOBBY" as const) : ("LIVE" as const),
    nemesis: { id: f.nemesis && !f.nemesis.droppedAt ? f.nemesis.id : null, name: f.nemesisName, portraitUrl: f.nemesis?.portraitUrl ?? null },
    owner: f.owner,
    arena: readArena(f.arena)?.name ?? null,
    join: f.join as BossJoin,
    seats: f.seats,
    hours: f.hours,
    heroes: f.roster.filter((r) => r.status === "IN" || f.encounter.status !== "CHALLENGED").map((r) => ({ id: r.character.id, name: called(r.character), portraitUrl: r.character.portraitUrl, mvp: r.mvp })),
    outcome: f.outcome as BossOutcome | null,
    how: f.how,
    rounds: f.rounds,
    phase: s ? s.phase + 1 : 1,
    raging: s?.raging ?? false,
    health: them ? them.hp / them.maxHp : 1,
    paused: Boolean(f.pausedAt),
    when: (f.endedAt ?? f.startedAt ?? f.createdAt).toISOString(),
  };
};
export type FightRow = ReturnType<typeof show>;

export const ENDS = { heroes: ["HEROES"], nemesis: ["NEMESIS"], away: ["RETREAT", "DRAW"] } as const satisfies Record<string, BossOutcome[]>;
export type EndFilter = keyof typeof ENDS;

/** For the front page: fights somebody can still join first, then the ones going on. */
export async function fightsNow(viewer: Viewer | null, take: number) {
  const rows = await db.bossFight.findMany({ where: { outcome: null, encounter: { thread: visibleThreads(viewer) } }, orderBy: { createdAt: "desc" }, take: 20, select: row });
  return rows.map(show).sort((a, b) => Number(b.stage === "LOBBY") - Number(a.stage === "LOBBY")).slice(0, take);
}

/** Everything on the Nemesis page: what is open, what is going on, who is out there, and how it went before. */
export async function nemesisHub(viewer: Viewer | null, { filter, page }: { filter: EndFilter | null; page: number }) {
  const seen = { encounter: { thread: visibleThreads(viewer) } } satisfies Prisma.BossFightWhereInput;
  const past: Prisma.BossFightWhereInput = { ...seen, outcome: { in: filter ? [...ENDS[filter]] : ["HEROES", "NEMESIS", "RETREAT", "DRAW"] } };
  const [open, history, total, nemeses] = await Promise.all([
    db.bossFight.findMany({ where: { ...seen, outcome: null }, orderBy: { createdAt: "desc" }, take: 40, select: row }),
    db.bossFight.findMany({ where: past, orderBy: { endedAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE, select: row }),
    db.bossFight.count({ where: past }),
    db.character.findMany({
      where: { isNemesis: true, threatFile: { moderationStatus: "APPROVED" }, ...ON_SHOW },
      orderBy: [{ nemesisWins: "desc" }, { name: "asc" }],
      take: 60,
      select: { ...person.select, nemesisWins: true, nemesisLosses: true, user: { select: { username: true } }, stats: { select: { rank: true } }, threatFile: { select: { tier: true, file: true } }, bossFights: { where: { outcome: null }, take: 1, select: { encounter: { select: { threadId: true } } } } },
    }),
  ]);
  const fights = open.map(show);
  return {
    lobbies: fights.filter((f) => f.stage === "LOBBY"),
    live: fights.filter((f) => f.stage === "LIVE"),
    history: history.map(show),
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
    total,
    nemeses: nemeses.map((c) => ({ id: c.id, name: called(c), portraitUrl: c.portraitUrl, player: c.user.username, wins: c.nemesisWins, losses: c.nemesisLosses, rank: c.stats?.rank ?? "", tier: c.threatFile!.tier as TierKey, intro: readFile(c.threatFile!.file).intro, threadId: c.bossFights[0]?.encounter.threadId ?? null })),
  };
}
export type NemesisCard = Awaited<ReturnType<typeof nemesisHub>>["nemeses"][number];

/** What a character page says about it: whether they are one, their file for whoever may read it, and their record. */
export async function nemesisPart(characterId: string, viewer: Viewer | null) {
  const c = await db.character.findUnique({
    where: { id: characterId },
    select: { userId: true, isNemesis: true, nemesisWins: true, nemesisLosses: true, threatFile: { select: { tier: true, file: true, moderationStatus: true, modComment: true } }, bossFights: { where: { outcome: null, encounter: { thread: visibleThreads(viewer) } }, take: 1, select: { encounter: { select: { status: true, threadId: true } } } }, _count: { select: { bossFights: { where: { outcome: { in: ["HEROES", "NEMESIS", "RETREAT", "DRAW"] } } } } } },
  });
  if (!c) return null;
  const owner = viewer?.id === c.userId;
  const file = c.threatFile;
  const approved = file?.moderationStatus === "APPROVED";
  const shown = file && c.isNemesis && (approved || owner || isMod(viewer)) ? shownFile(file.file, 0, owner || isMod(viewer)) : null;
  const arena = await arenaBy(shown?.arena ?? null);
  const [last, other, stood, brought] = await Promise.all([
    db.bossFight.findFirst({ where: { nemesisId: characterId, outcome: { in: ["HEROES", "NEMESIS"] } }, orderBy: { settledAt: "desc" }, select: { outcome: true } }),
    owner && !c.isNemesis ? db.character.findFirst({ where: { userId: viewer.id, isNemesis: true }, select: { name: true, alias: true } }) : null,
    db.bossSeat.count({ where: { characterId, status: { in: ["IN", "OUT"] }, fight: { outcome: { in: ["HEROES", "NEMESIS", "RETREAT", "DRAW"] } } } }),
    db.bossSeat.count({ where: { characterId, status: "IN", fight: { outcome: "HEROES" } } }),
  ]);
  const [now] = c.bossFights;
  return {
    owner,
    isNemesis: c.isNemesis,
    /** Who would have to make room for them. */
    instead: other && called(other),
    wins: c.nemesisWins,
    losses: c.nemesisLosses,
    fights: c._count.bossFights,
    /** They keep that title until somebody brings them down. */
    unbroken: last?.outcome === "NEMESIS",
    file: shown,
    arena,
    status: owner || isMod(viewer) ? (file?.moderationStatus ?? null) : approved ? ("APPROVED" as const) : null,
    modComment: owner ? (file?.modComment ?? null) : null,
    fight: now ? { threadId: now.encounter.threadId, lobby: now.encounter.status === "CHALLENGED" } : null,
    /** Boss fights on the other side of it. */
    hero: { stood, brought },
  };
}
export type NemesisPart = NonNullable<Awaited<ReturnType<typeof nemesisPart>>>;

/** For the desk on the home page: whatever somebody is waiting for the viewer to do. */
export async function bossTasks(viewer: Viewer) {
  const [seats, led, sentBack] = await Promise.all([
    db.bossSeat.findMany({ where: { userId: viewer.id, status: { in: ["IN", "INVITED"] }, fight: { outcome: null } }, include: { character: person, fight: { select: { nemesisName: true, pausedAt: true, state: true, deadline: true, encounter: { select: { status: true, threadId: true, round: true, combatants: { select: { characterId: true } } } } } } } }),
    db.bossFight.findMany({ where: { ownerId: viewer.id, outcome: null }, select: { nemesisName: true, seats: true, pausedAt: true, state: true, deadline: true, encounter: { select: { status: true, threadId: true } }, roster: { select: { status: true } } } }),
    db.threatFile.findFirst({ where: { ownerId: viewer.id, moderationStatus: "DENIED", character: { isNemesis: true } }, select: { modComment: true, character: person } }),
  ]);
  const out: { key: string; title: string; detail: string | null; href: string; tone: "fight" | "fix" }[] = [];
  for (const s of seats) {
    const href = `/threads/${s.fight.encounter.threadId}#fight`;
    const saved = s.fight.state as { s: { side: string; round: number }; heroes: Record<string, { state: string; moved: number }>; order: string[] } | null;
    if (s.status === "INVITED") out.push({ key: `boss-in:${s.id}`, title: `${s.fight.nemesisName} is calling ${called(s.character)} out`, detail: "Join the fight, or turn it down.", tone: "fight", href });
    else if (saved && !s.fight.pausedAt && saved.s.side === "HEROES" && saved.order.includes(s.characterId) && saved.heroes[s.characterId]?.state === "IN" && saved.heroes[s.characterId].moved < saved.s.round) out.push({ key: `boss-go:${s.id}`, title: `Your move: ${called(s.character)} against ${s.fight.nemesisName}`, detail: `Round ${saved.s.round} of a boss fight.`, tone: "fight", href });
  }
  for (const f of led) {
    const href = `/threads/${f.encounter.threadId}#fight`;
    const saved = f.state as { s: { side: string; round: number } } | null;
    const asked = f.roster.filter((r) => r.status === "ASKED").length;
    const ready = f.roster.filter((r) => r.status === "IN").length;
    if (saved && saved.s.side === "NEMESIS" && !f.pausedAt) out.push({ key: `boss-turn:${f.encounter.threadId}`, title: `Your turn as ${f.nemesisName}`, detail: `Round ${saved.s.round} of a boss fight.`, tone: "fight", href });
    if (asked > 0) out.push({ key: `boss-asked:${f.encounter.threadId}`, title: asked === 1 ? `Somebody wants to stand against ${f.nemesisName}` : `${asked} heroes want to stand against ${f.nemesisName}`, detail: "Let them in, or turn them away.", tone: "fight", href });
    if (!saved && ready >= f.seats) out.push({ key: `boss-full:${f.encounter.threadId}`, title: `Everybody is ready for ${f.nemesisName}`, detail: "All the places are taken. You can begin.", tone: "fight", href });
  }
  if (sentBack) out.push({ key: "boss-file", title: `The threat file of ${called(sentBack.character)} was sent back`, detail: sentBack.modComment ?? "Change it, and send it in again.", tone: "fix", href: "/nemesis/build" });
  return out;
}

/** Heroes a Nemesis can call out by name: everybody's own characters, except for the ones of the player who calls. */
export async function heroesToCall(viewer: Viewer) {
  const rows = await db.character.findMany({ where: { approved: true, isNpc: false, userId: { not: viewer.id } }, orderBy: { name: "asc" }, take: 500, select: { id: true, name: true, alias: true, user: { select: { username: true } } } });
  return rows.map((c) => ({ id: c.id, name: called(c), player: c.user.username })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Everybody one player could make their Nemesis. */
export async function couldBeNemesis(userId: string) {
  const rows = await db.character.findMany({ where: { userId, approved: true, droppedAt: null, isSystemNpc: false }, orderBy: [{ isNpc: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, alias: true, isNpc: true, portraitUrl: true } });
  return rows.map((c) => ({ id: c.id, name: called(c), isNpc: c.isNpc, portraitUrl: c.portraitUrl }));
}

/** What the editor needs besides the file: them at full strength, and heroes of ordinary strength to try the file on. */
export async function forTheEditor(characterId: string, viewer: Viewer) {
  const [c, ranks, usual, trusted] = await Promise.all([
    db.character.findUnique({ where: { id: characterId }, include: { ...subjectInclude, immunities: { where: { status: "ACTIVE" } } } }),
    getRanks(),
    db.characterStats.aggregate({ where: { character: { approved: true, isNpc: false, unranked: false } }, _avg: { total: true } }),
    trustedWithNpcs(db, viewer),
  ]);
  const boss = c && c.approved ? fresh(c, ranks) : null;
  return boss && { boss, against: sparring(Math.max(ATTRIBUTE_KEYS.length, Math.round(usual._avg.total ?? c!.stats!.total)), ranks, BOSS.heroesMin + 1, boss.scale), trusted };
}
