import { beyondPlayers } from "../scale/rules";
import { NPC_FREE, suggestion } from "../scale/canon";
import { sheetScale } from "../scale/setting";
import type { z } from "zod";
import { ApiError } from "../api";
import { recountSoon } from "../atlas/territory";
import { ATTRIBUTE_KEYS, ATTRIBUTES, pickStats, type StatBlock } from "../attributes";
import { lockPlayer } from "../boosters/purse";
import { abilityRows, checkAbilities, ownedCosmetics, resistancesFor, saveTeams } from "../characters";
import { db, type Tx } from "../db";
import { finishDraft } from "../drafts";
import { getRanks } from "../economy";
import { assertFonts } from "../font-shop";
import { nameKey } from "../names";
import { busyWith } from "../fighters";
import { leaveFights } from "../leave-fights";
import { notify, queueChanged } from "../notify";
import { readResistances } from "../powers";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import type { npcSchema } from "../schemas";
import { attributeCeiling, calculateTotal, getRank } from "../stats";
import { NPC, npcCountCap, npcRange, rangeWords, type NpcRange } from "./limits";

type NpcData = z.output<typeof npcSchema>;

const display = (c: { name: string; alias: string | null }) => c.alias || c.name;
const gone = () => new ApiError(404, "That NPC does not exist.");

/** The strongest character this player has in play. How strong their NPCs can be follows from it. */
export async function strongest(tx: Tx | typeof db, userId: string) {
  const best = await tx.characterStats.findFirst({ where: { character: { userId, isNpc: false, approved: true } }, orderBy: { total: "desc" }, select: { total: true, character: { select: { id: true, name: true, alias: true } } } });
  return best && { id: best.character.id, total: best.total, name: display(best.character) };
}

/** Somebody who has shown that they know how things go here, or who decides about these things. A turned-down NPC starts the count again. */
export async function trustedWithNpcs(tx: Tx | typeof db, viewer: Pick<Viewer, "id" | "role">) {
  if (isMod(viewer)) return true;
  const { npcDeniedAt } = await tx.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { npcDeniedAt: true } });
  return (await tx.post.count({ where: { authorId: viewer.id, moderationStatus: "APPROVED", createdAt: npcDeniedAt ? { gt: npcDeniedAt } : undefined } })) >= NPC.trustedPosts;
}

/** How many NPCs this player has and may have, and how strong each of them can be. */
export async function npcRoom(tx: Tx | typeof db, userId: string, exceptId?: string) {
  const [best, count, { boosterTier }] = await Promise.all([
    strongest(tx, userId),
    tx.character.count({ where: { userId, isNpc: true, isSystemNpc: false, droppedAt: null, id: { not: exceptId } } }),
    tx.user.findUniqueOrThrow({ where: { id: userId }, select: { boosterTier: true } }),
  ]);
  return { count, cap: npcCountCap(boosterTier), strongest: best, range: best && npcRange(best.total) };
}
export type NpcRoom = Awaited<ReturnType<typeof npcRoom>>;

/** The six attributes together have to be in range, and no single one may take more than its share. */
function checkNpcStats(stats: StatBlock, range: NpcRange, best: { name: string; total: number }) {
  const total = calculateTotal(stats);
  if (total < range.floor || total > range.cap) throw new ApiError(422, `Your NPC’s total has to be ${rangeWords(range)}, because your strongest character, ${best.name}, has ${best.total}. This is ${total}.`, { stats: `It has to be ${rangeWords(range)}.` });
  const most = attributeCeiling(range.cap);
  for (const key of ATTRIBUTE_KEYS) if (stats[key] > most) throw new ApiError(422, `${ATTRIBUTES[key].label} can be at most ${most} for this NPC.`, { [`stats.${key}`]: `At most ${most}.` });
}

/** One name each, among the NPCs of one player. */
async function assertNameFree(tx: Tx, userId: string, name: string, exceptId?: string) {
  const other = await tx.character.findFirst({ where: { userId, isNpc: true, isSystemNpc: false, droppedAt: null, id: { not: exceptId }, name: { equals: name, mode: "insensitive" } }, select: { name: true } });
  if (other) throw new ApiError(409, `There already is an NPC called ${other.name} in this cast. Give this one a different name.`, { name: "This name is taken." });
}

/**
 * Nobody gets around a claim by writing somebody else's character as an NPC. The same mantle is fine: there can be
 * another Robin in the background. The same person is not.
 */
async function assertNotPlayed(tx: Tx, viewer: Viewer, npc: { name: string; alias?: string | null }) {
  const played = await tx.character.findMany({ where: { kind: "CANON", isNpc: false, claimedAs: { not: null }, droppedAt: null }, select: { name: true, alias: true, userId: true, user: { select: { username: true } } } });
  const keys = [npc.name, npc.alias].flatMap((n) => (n && nameKey(n)) || []);
  const who = played.find((c) => keys.includes(nameKey(c.name)) || (c.alias && nameKey(c.alias) === nameKey(npc.name)));
  if (!who) return;
  const why = who.userId === viewer.id ? `You play ${display(who)} yourself, so they cannot be an NPC as well.` : `${display(who)} is played by ${who.user.username}. Ask them for a scene together, or choose somebody else.`;
  throw new ApiError(409, why, { name: "Somebody plays this character." });
}

/** What both a new NPC and a changed one save. Everything here was checked by npcSchema already. */
const sheetOf = (input: NpcData) => ({ name: input.name, alias: input.alias ?? null, species: input.species ?? null, backstory: input.backstory, portraitUrl: input.portraitUrl, weaknesses: input.weaknesses });

/**
 * A new member of the supporting cast. A player's own is held to the strength of their best character, and to how many
 * they may have. One for the forum is made by staff, has no limits, and can be used by everybody.
 */
export async function createNpc(viewer: Viewer, input: NpcData) {
  const { forForum } = input;
  if (forForum && !isMod(viewer)) throw new ApiError(403, "Only staff can make NPCs for the whole forum.");
  if (!takeToken(`npc:${viewer.id}`, isMod(viewer) ? 60 : 30, 60 * 60_000)) throw new ApiError(429, "That is a lot of new NPCs in one hour. Take a breath and try again later.");
  await assertFonts(viewer.id, input.backstory);
  const made = await db.$transaction(async (tx) => {
    // One at a time for each player, so two tabs cannot share the last place.
    await lockPlayer(tx, viewer.id);
    const ranks = await getRanks(tx);
    const total = calculateTotal(input.stats);
    if (!forForum) {
      const room = await npcRoom(tx, viewer.id);
      if (!room.strongest || !room.range) throw new ApiError(409, "You need at least one approved character first.");
      if (room.count >= room.cap) throw new ApiError(409, `You have ${room.count} NPCs, and that is all you have room for. Delete one first${room.cap < npcCountCap(3) ? ", or boost the Discord server for more places" : ""}.`);
      checkNpcStats(input.stats, room.range, room.strongest);
      await assertNameFree(tx, viewer.id, input.name);
      await assertNotPlayed(tx, viewer, input);
    }
    const rank = getRank(total, ranks);
    checkAbilities(input, rank);
    const scale = sheetScale(viewer, { ...input, isNpc: true });
    // Nobody brings somebody as big as Superman into the background without a moderator.
    const live = forForum || (scale <= NPC_FREE && (await trustedWithNpcs(tx, viewer)));
    const npc = await tx.character.create({
      data: {
        ...sheetOf(input),
        userId: viewer.id,
        kind: "ORIGINAL",
        isNpc: true,
        isSystemNpc: forForum,
        moderationStatus: live ? "APPROVED" : "PENDING",
        approved: live,
        resistances: resistancesFor(input),
        restraint: input.restraint ?? suggestion({ ...input, isNpc: true })?.restraint,
        scaleBy: "SHEET",
        unranked: beyondPlayers(scale),
        stats: { create: { ...input.stats, total, rank: rank.rankName, scale } },
        abilities: { create: abilityRows(input) },
        cosmetics: { create: await ownedCosmetics(tx, viewer.id, input.cosmetics) },
      },
    });
    if (input.factionIds) await saveTeams(tx, npc.id, input.factionIds);
    return npc;
  });
  await finishDraft(viewer.id, input.draft);
  if (!made.approved) queueChanged();
  return { id: made.id, status: made.moderationStatus };
}

/** Whoever may change this NPC: its player, and any member of staff if it is one of the forum's. */
async function keep(tx: Tx, viewer: Viewer, id: string) {
  const npc = await tx.character.findUnique({ where: { id }, include: { stats: true, combatants: { where: busyWith(id), take: 1, select: { id: true } } } });
  if (!npc?.stats || !npc.isNpc) throw gone();
  if (npc.userId !== viewer.id && !(npc.isSystemNpc && isMod(viewer))) throw npc.moderationStatus === "APPROVED" || isMod(viewer) ? new ApiError(403, npc.isSystemNpc ? "Only staff look after the forum’s NPCs." : `${npc.name} is somebody else’s NPC.`) : gone();
  return { ...npc, stats: npc.stats };
}
const busy = (name: string) => new ApiError(409, `${name} is in a fight. Finish it or yield first.`);

/**
 * Changes a sheet. Nobody has to read it again, because it cannot leave its range. One that was turned down goes back to
 * the moderators. Points that stay the same are left alone, even if the range has moved since.
 */
export async function updateNpc(viewer: Viewer, id: string, input: NpcData) {
  const { status, asked } = await db.$transaction(async (tx) => {
    const npc = await keep(tx, viewer, id);
    await lockPlayer(tx, npc.userId);
    if (npc.droppedAt) throw new ApiError(409, `${npc.name} has been deleted. Bring them back first.`);
    if (npc.combatants.length > 0) throw busy(npc.name);
    await assertFonts(viewer.id, input.backstory, npc.backstory);
    const ranks = await getRanks(tx);
    const before = pickStats(npc.stats);
    const total = calculateTotal(input.stats);
    if (!npc.isSystemNpc) {
      if (ATTRIBUTE_KEYS.some((k) => before[k] !== input.stats[k])) {
        const room = await npcRoom(tx, npc.userId, id);
        if (!room.strongest || !room.range) throw new ApiError(409, "Their points can only change while you have an approved character.", { stats: "You need an approved character for this." });
        checkNpcStats(input.stats, room.range, room.strongest);
      }
      const renamed = nameKey(npc.name) !== nameKey(input.name) || nameKey(npc.alias ?? "") !== nameKey(input.alias ?? "");
      await assertNameFree(tx, npc.userId, input.name, id);
      if (renamed) await assertNotPlayed(tx, viewer, input);
    }
    const rank = getRank(total, ranks);
    checkAbilities(input, rank);
    const again = npc.moderationStatus === "DENIED";
    const wanted = sheetScale(viewer, { ...input, isNpc: true }, npc.stats.scale);
    const tooBig = !npc.isSystemNpc && wanted > NPC_FREE && wanted > npc.stats.scale;
    const live = again && !tooBig && (await trustedWithNpcs(tx, viewer));
    // One that is in play stays there, at the scale it has, while a moderator thinks about a bigger one.
    const asked = tooBig && npc.moderationStatus === "APPROVED";
    const scale = asked ? npc.stats.scale : wanted;
    const moderationStatus = !again ? npc.moderationStatus : live ? "APPROVED" : "PENDING";
    await tx.ability.deleteMany({ where: { characterId: id } });
    await tx.characterCosmetic.deleteMany({ where: { characterId: id } });
    if (input.factionIds) await saveTeams(tx, id, input.factionIds);
    await tx.characterStats.update({ where: { characterId: id }, data: { ...input.stats, total, rank: rank.rankName, scale } });
    await tx.character.update({
      where: { id },
      data: {
        ...sheetOf(input),
        resistances: resistancesFor(input, readResistances(npc.resistances)),
        restraint: input.restraint ?? npc.restraint,
        ...(scale !== npc.stats.scale && { scaleBy: "SHEET" }),
        ...(beyondPlayers(scale) !== beyondPlayers(npc.stats.scale) && { unranked: beyondPlayers(scale) }),
        ...(asked ? { scaleAsk: wanted, scaleAskWhy: "Asked for on their sheet.", scaleAskAt: new Date() } : wanted !== npc.stats.scale && { scaleAsk: null, scaleAskWhy: null, scaleAskAt: null }),
        moderationStatus,
        approved: moderationStatus === "APPROVED",
        ...(again && { modComment: null, submittedAt: new Date() }),
        abilities: { create: abilityRows(input) },
        cosmetics: { create: await ownedCosmetics(tx, viewer.id, input.cosmetics) },
      },
    });
    return { status: moderationStatus, asked };
  });
  if (status === "PENDING" || asked) queueChanged();
  return { id, status, asked };
}

/** Out of every list at once, and back again for a while if it was a mistake. Old posts keep them. */
export async function deleteNpc(viewer: Viewer, id: string, reason: string | null) {
  const npc = await db.$transaction(async (tx) => {
    const found = await tx.character.findUnique({ where: { id }, select: { isNpc: true, userId: true } });
    // An admin can delete anybody's. That is how one without a player goes.
    const npc = viewer.role === "ADMIN" && found?.isNpc ? await keep(tx, { ...viewer, id: found.userId }, id) : await keep(tx, viewer, id);
    if (npc.droppedAt) throw new ApiError(409, `${npc.name} has already been deleted.`);
    if (npc.combatants.length > 0) throw busy(npc.name);
    // What a moderator decided stays as it was, so that bringing them back does not need a new decision.
    await tx.character.update({ where: { id }, data: { droppedAt: new Date(), approved: false, deletedById: viewer.id, deletionReason: reason } });
    if (npc.userId !== viewer.id) await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "CHARACTER", targetId: id, action: "NPC_DELETE", comment: reason } });
    return npc;
  });
  await leaveFights([id]);
  if (npc.userId !== viewer.id) await notify(npc.userId, { type: "MODERATION", title: `${npc.name} was deleted`, body: [reason, `They can be brought back within ${NPC.restoreDays} days.`].filter(Boolean).join("\n\n"), href: `/characters/${id}` });
  queueChanged();
  recountSoon();
  return { days: NPC.restoreDays };
}

/** Everything comes back as it was, whatever a moderator had decided included. */
export async function restoreNpc(viewer: Viewer, id: string) {
  const { npc, live } = await db.$transaction(async (tx) => {
    const found = await tx.character.findUnique({ where: { id }, select: { isNpc: true, userId: true, deletedById: true } });
    const npc = viewer.role === "ADMIN" && found?.isNpc ? await keep(tx, { ...viewer, id: found.userId }, id) : await keep(tx, viewer, id);
    if (!npc.droppedAt) throw new ApiError(409, `${npc.name} has not been deleted.`);
    if (npc.deletedById && npc.deletedById !== npc.userId && !isMod(viewer)) throw new ApiError(403, `An admin deleted ${npc.name}. Ask the staff if you want them back.`);
    if (Date.now() - npc.droppedAt.getTime() >= NPC.restoreDays * 86_400_000) throw new ApiError(410, `${npc.name} was deleted more than ${NPC.restoreDays} days ago, so they cannot be brought back any more.`);
    await lockPlayer(tx, npc.userId);
    if (!npc.isSystemNpc) {
      const { count, cap } = await npcRoom(tx, npc.userId);
      if (count >= cap) throw new ApiError(409, `There is no room for ${npc.name}: ${count} of ${cap} places are taken. Delete another NPC first.`);
      await assertNameFree(tx, npc.userId, npc.name, id);
    }
    const live = npc.moderationStatus === "APPROVED";
    await tx.character.update({ where: { id }, data: { droppedAt: null, deletedById: null, deletionReason: null, approved: live } });
    return { npc, live };
  });
  queueChanged();
  recountSoon();
  return { name: npc.name, live };
}

/** The page with somebody's own cast: who is in it, and who can still be brought back. */
export async function myCast(viewer: Viewer) {
  const select = { id: true, name: true, alias: true, portraitUrl: true, isSystemNpc: true, moderationStatus: true, modComment: true, droppedAt: true, deletedById: true, deletionReason: true, stats: { select: { total: true, rank: true } } } as const;
  const back = new Date(Date.now() - NPC.restoreDays * 86_400_000);
  const [room, trusted, cast, deleted, forum] = await Promise.all([
    npcRoom(db, viewer.id),
    trustedWithNpcs(db, viewer),
    db.character.findMany({ where: { userId: viewer.id, isNpc: true, isSystemNpc: false, droppedAt: null }, orderBy: { createdAt: "asc" }, select }),
    db.character.findMany({ where: { isNpc: true, droppedAt: { gt: back }, ...(isMod(viewer) ? { OR: [{ userId: viewer.id }, { isSystemNpc: true }] } : { userId: viewer.id }) }, orderBy: { droppedAt: "desc" }, select }),
    db.character.findMany({ where: { isSystemNpc: true, droppedAt: null }, orderBy: { name: "asc" }, select }),
  ]);
  return { room, trusted, cast, deleted, forum };
}

/** What the sheet needs to know when it is for an NPC. */
export async function npcFormData(viewer: Viewer, characterId?: string) {
  const [room, trusted, names] = await Promise.all([
    npcRoom(db, viewer.id, characterId),
    trustedWithNpcs(db, viewer),
    db.character.findMany({ where: { userId: viewer.id, isNpc: true, isSystemNpc: false, droppedAt: null, id: { not: characterId } }, select: { name: true } }),
  ]);
  return { ...room, trusted, names: names.map((n) => n.name) };
}
export type NpcForm = Awaited<ReturnType<typeof npcFormData>>;
