import { ApiError } from "./api";
import { pickStats } from "./attributes";
import { callTime, takeTurn, whoGoesFirst, type CombatAction, type CombatLog } from "./combat-engine";
import { threadTurned } from "./comics/count";
import { db } from "./db";
import { getRanks } from "./economy";
import { calledBy } from "./cards/view";
import { fighterData, fighterInclude, toAbilitySpecs, toFighter, takeItem, type CombatantRow } from "./fighters";
import { finishDraft } from "./drafts";
import { assertFonts } from "./font-shop";
import { assertSpeaker, onPosted, visibleThreads } from "./forum";
import { audit } from "./moderation";
import { notify, threadChanged } from "./notify";
import { fightOver } from "./phone/newsroom";
import { RULES } from "./rules";
import { assertEffort, noteAllOut } from "./scale/fights";
import type { Effort } from "./scale/rules";
import { getRank, maxEnergy, maxHp } from "./stats";
import { isMod, type Viewer } from "./roles";
import type { Prisma } from "../generated/prisma/client";

export async function challenge(viewer: Viewer, input: { threadId: string; attackerId: string; defenderId: string }) {
  if (input.attackerId === input.defenderId) throw new ApiError(422, "Choose someone else to fight.");
  const attacker = (await assertSpeaker(viewer.id, input.attackerId))!;
  const thread = await db.thread.findFirst({ where: { id: input.threadId, ...visibleThreads(viewer) }, include: { encounters: { where: { status: { in: ["CHALLENGED", "ACTIVE"] } }, take: 1 } } });
  if (!thread) throw new ApiError(404, "That thread does not exist.");
  if (thread.locked) throw new ApiError(409, "This thread is locked.");
  if (thread.encounters.length > 0) throw new ApiError(409, "This thread already has a fight or an open challenge.");

  const defender = await db.character.findFirst({ where: { id: input.defenderId, approved: true } });
  if (!defender) throw new ApiError(404, "That character is not available to fight.");
  // Whoever brings one of the forum's NPCs into a fight plays them. The same goes for their own.
  const answering = defender.isSystemNpc ? viewer.id : defender.userId;
  const solo = answering === viewer.id;
  if (solo && !attacker.isNpc && !defender.isNpc) throw new ApiError(422, "You cannot fight your own character. One of the two has to be an NPC.");

  const ranks = await getRanks();
  const sheets = await db.characterStats.findMany({ where: { characterId: { in: [input.attackerId, input.defenderId] } } });
  const abilities = await db.ability.findMany({ where: { characterId: { in: [input.attackerId, input.defenderId] } } });
  const row = (id: string, challenger: boolean, playedById: string) => {
    const sheet = sheets.find((s) => s.characterId === id);
    if (!sheet) throw new ApiError(409, "That character has no stats.");
    const stats = pickStats(sheet);
    const hp = maxHp(stats, getRank(sheet.total, ranks));
    const energy = maxEnergy(stats, toAbilitySpecs(abilities.filter((a) => a.characterId === id)));
    return { characterId: id, challenger, playedById, hp, maxHp: hp, energy, maxEnergy: energy, scale: sheet.scale };
  };

  const encounter = await db.encounter.create({ data: { threadId: thread.id, combatants: { create: [row(input.attackerId, true, viewer.id), row(input.defenderId, false, answering)] } } });
  if (solo) {
    // There is nobody to ask, so it starts at once.
    const { first } = await respond(viewer, { encounterId: encounter.id, accept: true });
    return { id: encounter.id, first };
  }
  await notify(answering, {
    type: "COMBAT",
    title: `${calledBy(attacker)} challenged ${calledBy(defender)}`,
    body: `Accept or decline in "${thread.title}".`,
    href: `/threads/${thread.id}#fight`,
  });
  threadChanged(thread.id);
  return { id: encounter.id, first: null };
}

/** Who makes this fighter's moves. Rows from before NPCs do not say, and then it is the character's player. */
const playerOf = (row: { playedById: string | null; character: { userId: string } }) => row.playedById ?? row.character.userId;
/** Staff can move the forum's NPCs too, so that nobody is stuck in a fight with one. */
const mayMove = (viewer: Viewer, row: CombatantRow) => playerOf(row) === viewer.id || (row.character.isSystemNpc && isMod(viewer));

export async function respond(viewer: Viewer, input: { encounterId: string; accept: boolean }) {
  const encounter = await db.encounter.findUnique({ where: { id: input.encounterId }, include: { combatants: { include: fighterInclude }, thread: { select: { id: true, title: true } } } });
  if (!encounter || encounter.kind !== "DUEL" || encounter.status !== "CHALLENGED") throw new ApiError(409, "That challenge is no longer open.");
  const challenger = encounter.combatants.find((c) => c.challenger)!;
  const challenged = encounter.combatants.find((c) => !c.challenger)!;
  const solo = playerOf(challenger) === playerOf(challenged);
  const withdrawing = !input.accept && playerOf(challenger) === viewer.id;
  if (playerOf(challenged) !== viewer.id && !withdrawing) throw new ApiError(403, "Only the challenged player can answer this.");

  const ranks = await getRanks();
  const first = whoGoesFirst(toFighter(challenger, ranks), toFighter(challenged, ranks));
  const { count } = await db.encounter.updateMany({
    where: { id: encounter.id, status: "CHALLENGED" },
    data: input.accept ? { status: "ACTIVE", turnCharacterId: first.characterId } : { status: "DECLINED" },
  });
  if (count === 0) throw new ApiError(409, "That challenge is no longer open.");

  if (!withdrawing && !solo) {
    await notify(playerOf(challenger), {
      type: "COMBAT",
      title: input.accept ? `${calledBy(challenged.character)} accepted the fight` : `${calledBy(challenged.character)} declined the fight`,
      body: input.accept ? `${first.name} goes first.` : encounter.thread.title,
      href: `/threads/${encounter.thread.id}#fight`,
    });
  }
  threadChanged(encounter.thread.id);
  return { status: input.accept ? "ACTIVE" : "DECLINED", first: input.accept ? first.name : null };
}

type ResolveInput = {
  encounterId: string;
  attackerId: string;
  defenderId: string;
  action: { type: "strike" } | { type: "defend" } | { type: "prepare" } | { type: "yield" } | { type: "ability"; abilityId: string } | { type: "item"; itemId: string };
  how?: Effort;
  narration: string;
};

/** Plays one turn: runs the engine, saves both fighters, and posts the log to the thread. */
export async function resolve(viewer: Viewer, input: ResolveInput) {
  await assertFonts(viewer.id, input.narration);
  assertEffort(input.how ?? {}, input.narration);
  const result = await db.$transaction(async (tx) => {
    // Lock the encounter so two tabs cannot both play the same turn.
    await tx.$queryRaw`SELECT id FROM encounters WHERE id = ${input.encounterId}::uuid FOR UPDATE`;
    const encounter = await tx.encounter.findUnique({ where: { id: input.encounterId, kind: "DUEL" }, include: { combatants: { include: fighterInclude }, thread: true } });
    if (!encounter || encounter.status !== "ACTIVE") throw new ApiError(409, "That fight is over.");
    if (encounter.thread.locked && !isMod(viewer)) throw new ApiError(409, "This thread is locked.");

    const mine = encounter.combatants.find((c) => c.characterId === input.attackerId);
    const theirs = encounter.combatants.find((c) => c.characterId === input.defenderId && c.characterId !== input.attackerId);
    if (!mine || !theirs) throw new ApiError(404, "Those characters are not in this fight.");
    if (!mayMove(viewer, mine)) throw new ApiError(403, "You can only act for your own character.");
    const yielding = input.action.type === "yield";
    if (encounter.turnCharacterId !== mine.characterId && !yielding) throw new ApiError(409, `It is ${calledBy(theirs.character)}'s turn.`);

    const ranks = await getRanks(tx);
    const action: CombatAction = input.action.type === "item" ? await takeItem(tx, viewer.id, input.action.itemId) : input.action;
    const turn = takeTurn(encounter.id, encounter.round, toFighter(mine, ranks), toFighter(theirs, ranks), action, input.how);
    const { actor, target } = turn;

    // A round is one turn each, so it advances when the turn comes back to whoever opened. A lost turn counts as one taken.
    const played = { threadId: encounter.threadId, kind: "COMBAT" as const, combatLog: { path: ["encounterId"], equals: encounter.id } };
    const [turns, lost] = await Promise.all([tx.post.count({ where: played }), tx.post.count({ where: { ...played, AND: { combatLog: { path: ["again"], equals: true } } } })]);
    const round = Math.floor((turns + lost + (turn.log.again ? 2 : 1)) / 2) + 1;
    const log = round > RULES.maxRounds && !turn.log.winnerId ? callTime(turn) : turn.log;

    for (const [row, f] of [[mine, actor], [theirs, target]] as const)
      await tx.combatant.update({ where: { id: row.id }, data: fighterData(f) });

    const over = log.winnerId !== null || Boolean(log.events?.some((e) => e.type === "time"));
    await tx.encounter.update({
      where: { id: encounter.id },
      data: over ? { status: "ENDED", winnerId: log.winnerId, turnCharacterId: null } : { turnCharacterId: log.again ? mine.characterId : theirs.characterId, round },
    });

    const post = await tx.post.create({
      data: {
        threadId: encounter.threadId,
        authorId: viewer.id,
        characterId: mine.characterId,
        kind: "COMBAT",
        content: input.narration,
        combatLog: log as unknown as Prisma.InputJsonValue,
        moderationStatus: "APPROVED",
      },
    });
    await tx.thread.update({ where: { id: encounter.threadId }, data: { lastPostAt: new Date() } });
    return { post, log, over, since: encounter.createdAt, thread: encounter.thread, opponentId: playerOf(theirs), mine, theirs };
  });

  const { post, log, thread } = result;
  if (result.over) await fightOver(input.encounterId, !log.winnerId ? "drew" : input.action.type === "yield" ? "yielded" : "won");
  if (input.narration) await finishDraft(viewer.id, `fight:${input.encounterId}`);
  const coins = input.narration ? await onPosted(post.id) : 0; // the usual coins; a turn with no writing earns none

  const href = `/threads/${thread.id}#post-${post.id}`;
  // Whoever plays both sides knows what just happened.
  if (result.opponentId !== viewer.id) await notify(result.opponentId, {
    type: "COMBAT",
    title: result.over ? (log.winnerName ? `${log.winnerName} won the fight` : "The fight ended in a draw") : log.again ? `${log.target.name} lost a turn to ${log.move}` : `Your turn: ${log.actor.name} used ${log.move}`,
    body: log.damage > 0 ? `${log.damage} damage. ${log.target.name} has ${log.target.hp} of ${log.target.maxHp} HP.` : thread.title,
    href,
  });
  await noteAllOut(viewer, { encounterId: input.encounterId, threadId: thread.id, since: result.since }, log.actor, [{ on: log.target.name, log: log.attack ?? null }]);
  await threadTurned(thread.id);
  threadChanged(thread.id);
  return { postId: post.id, log, coins };
}

/** Moderators can close a fight nobody is finishing. There is no winner. */
export async function endFight(viewer: Viewer, encounterId: string) {
  const encounter = await db.encounter.findUnique({ where: { id: encounterId, kind: "DUEL" } });
  if (!encounter || (encounter.status !== "ACTIVE" && encounter.status !== "CHALLENGED")) throw new ApiError(409, "That fight is already over.");
  await db.encounter.update({ where: { id: encounterId }, data: { status: "ENDED", turnCharacterId: null } });
  await audit(viewer.id, { targetType: "THREAD", targetId: encounter.threadId, action: "END_FIGHT" });
  threadChanged(encounter.threadId);
}

export async function getOpenEncounter(threadId: string) {
  const encounter = await db.encounter.findFirst({ where: { threadId, kind: "DUEL", status: { in: ["CHALLENGED", "ACTIVE"] } }, include: { combatants: { include: fighterInclude } } });
  if (!encounter) return null;
  const players = [...new Set(encounter.combatants.map(playerOf))];
  const [ranks, names] = await Promise.all([getRanks(), db.user.findMany({ where: { id: { in: players } }, select: { id: true, username: true } })]);
  return {
    id: encounter.id,
    status: encounter.status as "CHALLENGED" | "ACTIVE",
    round: encounter.round,
    turnCharacterId: encounter.turnCharacterId,
    fighters: encounter.combatants
      .sort((a, b) => Number(b.challenger) - Number(a.challenger))
      .map((row) => ({
        ...toFighter(row, ranks),
        challenger: row.challenger,
        playerId: playerOf(row),
        player: names.find((n) => n.id === playerOf(row))?.username ?? row.character.user.username,
        cast: row.character.isSystemNpc ? ("forum" as const) : row.character.isNpc ? ("npc" as const) : null,
        portraitUrl: row.character.portraitUrl,
      })),
  };
}
export type OpenEncounter = NonNullable<Awaited<ReturnType<typeof getOpenEncounter>>>;
export type { CombatLog };
