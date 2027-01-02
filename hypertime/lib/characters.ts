import { ApiError } from "./api";
import { recountSoon } from "./atlas/territory";
import { mayKeep, ON_SHOW } from "./npcs/filters";
import { slotName } from "./ability-text";
import { tierInfo } from "./boosters/perks";
import { pickStats, type StatBlock } from "./attributes";
import { busyWith, toAbilitySpecs } from "./fighters";
import { db, type Tx } from "./db";
import { lockPlayer } from "./boosters/purse";
import { getRanks, saveStats } from "./economy";
import { clash, powersOf, readResistances, weaknessKey, type Resistance } from "./powers";
import { finishDraft } from "./drafts";
import { assertFonts } from "./font-shop";
import { nameKey } from "./names";
import { notify, queueChanged } from "./notify";
import { isMod, type Viewer } from "./roles";
import { RULES } from "./rules";
import type { characterSchema } from "./schemas";
import { abilityLimits, attributeCeiling, calculateTotal, getNextRank, getRank, isMove, maxEnergy, maxHp, slotOf, type Rank, type Slot } from "./stats";
import { supportFields } from "./support";
import { byPlace, MOST_TEAMS, moveTeam, type TeamMove } from "./teams";
import { beyondPlayers, isRestraint, SCALE, SCALES, scaleName, stepOf, toScale } from "./scale/rules";
import { suggestion } from "./scale/canon";
import { sheetScale } from "./scale/setting";
import type { z } from "zod";
import { ATTRIBUTE_KEYS, ATTRIBUTES } from "./attributes";
import type { Attribute, CharacterKind } from "../generated/prisma/enums";
import type { Prisma } from "../generated/prisma/client";

type CharacterData = z.output<typeof characterSchema>;

const sheetInclude = {
  user: { select: { id: true, username: true, avatarUrl: true, role: true } },
  _count: { select: { posts: true, combatants: true } },
  stats: true,
  abilities: { orderBy: { type: "asc" } },
  cosmetics: { include: { item: true } },
  memberships: { orderBy: byPlace, include: { faction: true } },
  immunities: { where: { status: { in: ["ASKED", "GRANTED", "ACTIVE"] } }, take: 1 },
  looks: { where: { use: "MAIN" }, select: { design: true } },
} satisfies Prisma.CharacterInclude;

/** Who the ranking is about: the characters people play. */
export const RANKED = { approved: true, unranked: false, isNpc: false } satisfies Prisma.CharacterWhereInput;

type Placed = { approved: boolean; unranked: boolean; isNpc: boolean; stats: { might: number; scale: number } | null };
/** Everybody on the same step of the ladder. */
const onStep = (step: number) => ({ gte: toScale(step, "low"), lte: toScale(step, "high") });
/** Ties share a place, so this counts only the characters strictly above. Null for anybody without a place. */
export const placeOf = async (c: Placed, step?: number) =>
  c.approved && !c.unranked && !c.isNpc && c.stats ? 1 + (await db.characterStats.count({ where: { might: { gt: c.stats.might }, ...(step !== undefined && { scale: onStep(step) }), character: RANKED } })) : null;
/** How often they beat somebody a whole step bigger or more. */
const upsetsOf = async (id: string, alone: boolean) => {
  const [{ count }] = await db.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM encounters e
    JOIN combatants me ON me."encounterId" = e.id AND me."characterId" = e."winnerId"
    JOIN combatants foe ON foe."encounterId" = e.id AND foe."characterId" <> e."winnerId"
    JOIN characters them ON them.id = foe."characterId"
    WHERE e."winnerId" = ${id}::uuid AND e.kind = 'DUEL' AND e.status = 'ENDED' AND foe.scale + foe.shift - me.scale - me.shift >= ${SCALE.underdog} AND (NOT ${alone} OR NOT them."isNpc")`;
  return count;
};

export type CharacterSheet = NonNullable<Awaited<ReturnType<typeof getCharacter>>>;

/** Unapproved characters are visible only to their player and to moderators. One dropped while approved stays readable. */
export async function getCharacter(id: string, viewer: Pick<Viewer, "id" | "role"> | null) {
  const character = await db.character.findUnique({ where: { id }, include: sheetInclude });
  if (!character?.stats) return null;
  const mine = character.userId === viewer?.id;
  const retired = character.droppedAt !== null && character.moderationStatus === "APPROVED";
  if (!character.approved && !retired && !mine && !isMod(viewer)) return null;

  // Beating an NPC is not something to brag about: only fights between two played characters count for them.
  const counts = { kind: "DUEL", status: "ENDED", ...(!character.isNpc && { combatants: { none: { character: { isNpc: true } } } }) } satisfies Prisma.EncounterWhereInput;
  const [ranks, wins, fights, active, place, stepPlace, upsets] = await Promise.all([
    getRanks(),
    db.encounter.count({ where: { ...counts, winnerId: id } }),
    db.encounter.count({ where: { AND: [counts, { winnerId: { not: null }, combatants: { some: { characterId: id } } }] } }),
    db.encounter.count({ where: { status: "ACTIVE", combatants: { some: { characterId: id } } } }),
    placeOf(character),
    placeOf(character, stepOf(character.stats.scale)),
    upsetsOf(id, !character.isNpc),
  ]);
  const stats = pickStats(character.stats);
  const rank = getRank(character.stats.total, ranks);
  const { modComment, _count, immunities, deletionReason, deletedById, scaleAsk, scaleAskWhy, scaleAskAt, restraint, ...rest } = character;
  const [held] = immunities;
  const inForce = held?.status === "ACTIVE" ? [held] : [];
  return {
    ...rest,
    modComment: mine || isMod(viewer) ? modComment : null,
    /** Why an NPC was deleted, and whether somebody else did it. */
    deletion: character.isNpc && character.droppedAt && (mine || isMod(viewer)) ? { reason: deletionReason, byStaff: deletedById !== null && deletedById !== character.userId } : null,
    powers: powersOf({ ...character, immunities: inForce }),
    /** In force, or asked for. Only their player and the moderators see one that is still a request. */
    immunityRow: held && (held.status === "ACTIVE" || mine || isMod(viewer)) ? { id: held.id, kind: held.kind, subject: held.subject, status: held.status } : null,
    stats: { ...stats, total: character.stats.total, rank: rank.rankName, scale: character.stats.scale, might: character.stats.might },
    restraint: isRestraint(restraint) ? restraint : null,
    /** Another scale they asked for, for their player and the moderators. */
    scaleAsk: scaleAsk !== null && (mine || isMod(viewer)) ? { scale: scaleAsk, why: scaleAskWhy ?? "", at: scaleAskAt } : null,
    /** What the built-in list makes of their name. */
    usual: suggestion(character),
    rank,
    nextRank: getNextRank(character.stats.total, ranks),
    hp: maxHp(stats, rank),
    energyPool: maxEnergy(stats, toAbilitySpecs(character.abilities)),
    record: { wins, losses: fights - wins, upsets },
    fighting: active > 0,
    played: _count.posts + _count.combatants > 0,
    place,
    /** Among everybody on the same step. */
    stepPlace,
    mine,
    /** They, or the staff for one of the forum's NPCs, can change the sheet and the card. */
    keeps: mine || (character.isSystemNpc && isMod(viewer)),
  };
}

export const rosterSelect = {
  id: true,
  name: true,
  alias: true,
  species: true,
  portraitUrl: true,
  unranked: true,
  isNpc: true,
  isSystemNpc: true,
  user: { select: { username: true } },
  stats: true,
  memberships: { orderBy: byPlace, select: { faction: { select: { slug: true, name: true, color: true } } } },
  cosmetics: { select: { type: true, item: { select: { design: true } } } },
} satisfies Prisma.CharacterSelect;
export type RosterCharacter = Prisma.CharacterGetPayload<{ select: typeof rosterSelect }>;

/** How many stand on each step of the ladder, smallest first. */
export async function stepCounts(npcs: boolean) {
  const rows = await db.characterStats.groupBy({ by: ["scale"], where: { character: { approved: true, ...(!npcs && { isNpc: false }) } }, _count: true });
  return SCALES.map((_, i) => rows.filter((r) => stepOf(r.scale) === i).reduce((sum, r) => sum + r._count, 0));
}

/** Strongest first, and after them whoever is not in the ranking. `cast` says whether NPCs are in it, or are all there is. */
export async function listRoster(filter: { q?: string; faction?: string; rank?: string; /** A step of the ladder. */ step?: number; ranked?: boolean; cast?: "with" | "without" | "only"; player?: string; take?: number } = {}): Promise<RosterCharacter[]> {
  const { cast = "with" } = filter;
  return db.character.findMany({
    where: {
      ...(filter.ranked ? RANKED : { ...ON_SHOW, ...(cast !== "with" && { isNpc: cast === "only" }) }),
      memberships: filter.faction ? { some: { faction: { slug: filter.faction } } } : undefined,
      stats: filter.rank || filter.step !== undefined ? { ...(filter.rank && { rank: filter.rank }), ...(filter.step !== undefined && { scale: onStep(filter.step) }) } : undefined,
      user: filter.player ? { username: { equals: filter.player, mode: "insensitive" } } : undefined,
      OR: filter.q ? [{ name: { contains: filter.q, mode: "insensitive" } }, { alias: { contains: filter.q, mode: "insensitive" } }, { user: { username: { contains: filter.q, mode: "insensitive" } } }] : undefined,
    },
    // In a team's list the supporting cast comes after everybody else. On the roster they stand between them.
    orderBy: [...(filter.faction && !filter.q ? [{ isNpc: "asc" as const }] : []), { unranked: "asc" }, { stats: { might: "desc" } }, { name: "asc" }],
    take: filter.take ?? 300,
    select: rosterSelect,
  });
}

/** The most points a sheet may hold: the first rank's cap, or what the character has already earned. */
export function pointCap(ranks: Rank[], earnedTotal = 0): number {
  return Math.max(ranks[0].maxTotal ?? 9999, earnedTotal);
}

function checkStats(stats: StatBlock, cap: number, previous?: StatBlock) {
  const total = calculateTotal(stats);
  if (total > cap) throw new ApiError(422, `That is ${total} points. This character can have ${cap}.`, { stats: `${total - cap} points over the limit of ${cap}.` });
  const ceiling = attributeCeiling(cap);
  for (const key of ATTRIBUTE_KEYS) {
    // Points bought in the shop may already be above the ceiling, and stay legal.
    if (stats[key] > Math.max(ceiling, previous?.[key] ?? 0))
      throw new ApiError(422, `${ATTRIBUTES[key].label} can be at most ${ceiling} for this character.`, { [`stats.${key}`]: `At most ${ceiling}.` });
  }
  return total;
}

/** Higher ranks have room for more. An immunity takes the place of one passive. */
export function checkAbilities(input: CharacterData, rank: Rank, immune = false) {
  const room = abilityLimits(rank.order);
  for (const type of Object.keys(room) as Slot[]) {
    const plural = slotName(type, input.abilities);
    const count = input.abilities.filter((a) => slotOf(a.type) === type).length;
    const most = room[type] - (immune && type === "PASSIVE" ? 1 : 0);
    if (count <= most) continue;
    const why = immune && type === "PASSIVE" ? "Their immunity takes up one of them." : "";
    throw new ApiError(422, `${rank.rankName} characters can have ${most} ${plural}, and this sheet has ${count}. ${why}`.trim(), { abilities: `At most ${most} ${plural} at this rank. ${why}`.trim() });
  }
}

export const abilityRows = (input: CharacterData) =>
  input.abilities.map((a) => ({
    ...a,
    ...(!isMove(a) && { damageType: null, extra: null, origin: "innate", sources: [] }),
    ...supportFields(a),
    ...(a.type === "SUPPORT" && { damageType: null }),
    ...(isMove(a) && { sources: a.sources.filter((s, i) => a.sources.findIndex((x) => nameKey(x) === nameKey(s)) === i) }),
    attribute: a.attribute.toUpperCase() as Attribute,
    // Only attacks and support moves are paid for and wait on a cooldown.
    cost: isMove(a) ? a.cost : 0,
    cooldown: isMove(a) ? a.cooldown : 0,
  }));

/** The free resistance from the sheet, next to whatever was bought. One raised to major stays major when its type changes. */
export function resistancesFor(input: CharacterData, before: Resistance[] = []): Resistance[] {
  const bought = before.filter((r) => r.from === "shop");
  const was = before.find((r) => r.from === "sheet");
  if (!input.resistance) {
    if (was?.tier === "major" || bought.length > 0) throw new ApiError(422, "You bought more resistance for this character, so they need one here too.", { resistance: "Choose a damage type." });
    return [];
  }
  const { type, origin } = input.resistance;
  if (bought.some((r) => r.type === type)) throw new ApiError(422, "They already resist that, from the shop.", { resistance: "Choose a different type. They already bought this one." });
  for (const r of bought) {
    const problem = clash(input.weaknesses, r.type);
    if (problem) throw new ApiError(422, `${problem} They bought that resistance.`, { weaknesses: problem });
  }
  return [{ type, tier: was?.tier ?? "minor", origin, from: "sheet" }, ...bought];
}

export async function ownedCosmetics(tx: Tx, userId: string, itemIds: string[]) {
  if (itemIds.length === 0) return [];
  const held = await tx.inventory.findMany({ where: { userId, itemId: { in: itemIds }, item: { cosmeticType: { in: ["OUTFIT", "EMBLEM", "WEAPON"] } } }, include: { item: true } });
  if (held.length !== new Set(itemIds).size) throw new ApiError(422, "You can only equip cosmetics you own.");
  const slots = new Set(held.map((h) => h.item.cosmeticType));
  if (slots.size !== held.length) throw new ApiError(422, "Each slot holds one cosmetic.");
  return held.map((h) => ({ itemId: h.itemId, type: h.item.cosmeticType! }));
}

/** Which characters take up a canon slot: anyone claimed, and any application still waiting. Not one dropped or turned down. */
const holdsSlot = { isNpc: false, droppedAt: null, OR: [{ claimedAs: { not: null } }, { moderationStatus: { not: "DENIED" } }] } satisfies Prisma.CharacterWhereInput;

/** How many canon characters this player may have, how many they do, and what they have left for original ones. */
export async function allowance(tx: Tx | typeof db, userId: string, exceptId?: string) {
  const [holders, originals, held, { boosterTier }] = await Promise.all([
    tx.character.findMany({ where: { userId, kind: "CANON", id: { not: exceptId }, ...holdsSlot }, orderBy: { createdAt: "asc" }, select: { name: true, alias: true, claimedAs: true } }),
    // One sent back for changes keeps the free place, the same way a paid one keeps its token.
    tx.character.count({ where: { userId, isNpc: false, kind: "ORIGINAL", tokenSpent: false, droppedAt: null, id: { not: exceptId } } }),
    tx.inventory.findMany({ where: { userId, item: { type: { in: ["CANON_SLOT", "OC_TOKEN"] } } }, select: { quantity: true, item: { select: { type: true } } } }),
    tx.user.findUniqueOrThrow({ where: { id: userId }, select: { boosterTier: true } }),
  ]);
  const count = (type: string) => held.filter((h) => h.item.type === type).reduce((sum, h) => sum + h.quantity, 0);
  const bought = Math.min(RULES.canonMax - RULES.canonFree, count("CANON_SLOT"));
  const slots = RULES.canonFree + bought;
  // Places that come with a boost are for either kind. Whoever has no place of their own is in one of them.
  const inLent = Math.max(0, holders.length - slots) + Math.max(0, originals - RULES.originalFree);
  return { canon: holders.length, accepted: holders.filter((c) => c.claimedAs !== null).length, names: holders.map((c) => c.alias || c.name), bought, slots, lent: Math.max(0, tierInfo(boosterTier).places - inLent), freeOriginals: Math.max(0, RULES.originalFree - originals), tokens: count("OC_TOKEN") };
}
export type Allowance = Awaited<ReturnType<typeof allowance>>;

/** Takes a canon slot, the free place for an original, or an OC token, or explains why not. Returns whether a token was spent. */
async function claimKind(tx: Tx, userId: string, kind: CharacterKind, exceptId?: string): Promise<boolean> {
  // One at a time per player, so two tabs cannot share the last slot.
  await lockPlayer(tx, userId);
  const { canon, slots, freeOriginals, lent } = await allowance(tx, userId, exceptId);
  if (kind === "CANON") {
    if (canon < slots || lent > 0) return false;
    const more = slots < RULES.canonMax ? "Buy another slot in the shop, or make an original character." : "That is the most anyone can have. You can still make original characters.";
    throw new ApiError(409, `You have room for ${slots} canon characters and you already have ${canon}. ${more}`);
  }
  if (freeOriginals > 0 || lent > 0) return false;
  const { count } = await tx.inventory.updateMany({ where: { userId, quantity: { gte: 1 }, item: { type: "OC_TOKEN" } }, data: { quantity: { decrement: 1 } } });
  if (count === 0) throw new ApiError(409, "Your free original character is taken, and another one costs an OC token. You can buy one in the shop.");
  return true;
}

/** A token is only used up once a character has been approved. Until then, giving up the application returns it. */
export async function returnToken(tx: Tx, character: { id: string; userId: string; tokenSpent: boolean }) {
  if (!character.tokenSpent || (await tx.coinTransaction.findUnique({ where: { dedupeKey: `character:${character.id}:approved` } }))) return;
  await tx.inventory.updateMany({ where: { userId: character.userId, item: { type: "OC_TOKEN" } }, data: { quantity: { increment: 1 } } });
}

export async function createCharacter(viewer: Viewer, input: CharacterData) {
  const { kind } = input;
  await assertFonts(viewer.id, input.backstory);
  const created = await db.$transaction(async (tx) => {
    const ranks = await getRanks(tx);
    const total = checkStats(input.stats, pointCap(ranks));
    checkAbilities(input, getRank(total, ranks));
    const waiting = await tx.character.count({ where: { userId: viewer.id, isNpc: false, moderationStatus: "PENDING" } });
    if (waiting >= 3) throw new ApiError(409, "You already have three characters waiting for review. Give the moderators a chance to catch up.");
    const tokenSpent = await claimKind(tx, viewer.id, kind);
    const scale = sheetScale(viewer, { ...input, isNpc: false });
    const character = await tx.character.create({
      data: {
        userId: viewer.id,
        kind,
        tokenSpent,
        name: input.name,
        alias: input.alias,
        species: input.species,
        backstory: input.backstory,
        portraitUrl: input.portraitUrl,
        weaknesses: input.weaknesses,
        restraint: input.restraint ?? suggestion({ ...input, isNpc: false })?.restraint,
        scaleBy: "SHEET",
        unranked: beyondPlayers(scale),
        resistances: resistancesFor(input),
        stats: { create: { ...input.stats, total, rank: getRank(total, ranks).rankName, scale } },
        abilities: { create: abilityRows(input) },
        cosmetics: { create: await ownedCosmetics(tx, viewer.id, input.cosmetics) },
      },
    });
    if (input.factionIds) await saveTeams(tx, character.id, input.factionIds);
    return character;
  });
  await finishDraft(viewer.id, input.draft);
  queueChanged();
  return { id: created.id, tokenSpent: created.tokenSpent };
}

/** Any edit to the sheet sends it back to review, so an approved character cannot drift. */
export async function updateCharacter(viewer: Viewer, id: string, input: CharacterData) {
  await db.$transaction(async (tx) => {
    // Returning a rank or training waits here, so the points cannot be both given back and kept.
    await lockPlayer(tx, viewer.id);
    const current = await tx.character.findUnique({ where: { id }, include: { stats: true, immunities: { where: { status: { in: ["ASKED", "GRANTED", "ACTIVE"] } } }, combatants: { where: busyWith(id), take: 1 } } });
    if (!current?.stats || current.userId !== viewer.id || current.droppedAt || current.isNpc) throw new ApiError(404, "That character does not exist.");
    if (current.combatants.length > 0) throw new ApiError(409, `${current.name} is in a fight. Finish it before changing the sheet.`);
    await assertFonts(viewer.id, input.backstory, current.backstory);
    const ranks = await getRanks(tx);
    const total = checkStats(input.stats, pointCap(ranks, current.stats.total), pickStats(current.stats));
    const resistances = resistancesFor(input, readResistances(current.resistances));
    if (current.weakTo && current.weaknessSwaps >= RULES.weaknessSwaps && weaknessKey(input.weaknesses) !== weaknessKey(current.weakTo as CharacterData["weaknesses"]))
      throw new ApiError(409, `${current.name} has already changed weaknesses once, and once is all anybody gets.`, { weaknesses: "These are settled now. Put them back the way they were." });
    const [immunity] = current.immunities;
    checkAbilities(input, getRank(total, ranks), Boolean(immunity));
    if (immunity) {
      const { immunity: held } = powersOf({ ...current, immunities: [immunity] });
      const broken = held?.kind === "type" ? input.weaknesses.some((w) => w.kind === "broad" && w.type === held.type) : held && !input.weaknesses.some((w) => w.kind === "suppress" && nameKey(w.source) === nameKey(held.source));
      if (broken) throw new ApiError(422, "That does not go with their immunity, or the one they asked for. End it from their page first.", { weaknesses: "This does not go with their immunity." });
    }
    const { kind } = input;
    // A canon character who was turned down gave their slot back, so sending them in again takes one.
    const lapsed = kind === "CANON" && !current.claimedAs && current.moderationStatus === "DENIED";
    let { tokenSpent } = current;
    if (kind !== current.kind || lapsed) {
      tokenSpent = await claimKind(tx, viewer.id, kind, id);
      if (kind !== current.kind) await returnToken(tx, current);
    }

    await tx.ability.deleteMany({ where: { characterId: id } });
    await tx.characterCosmetic.deleteMany({ where: { characterId: id } });
    if (input.factionIds) await saveTeams(tx, id, input.factionIds);
    const scale = sheetScale(viewer, { ...input, isNpc: false }, current.stats.scale);
    await tx.characterStats.update({ where: { characterId: id }, data: { ...input.stats, total, rank: getRank(total, ranks).rankName, scale } });
    await tx.character.update({
      where: { id },
      data: {
        kind,
        tokenSpent,
        name: input.name,
        alias: input.alias ?? null,
        species: input.species ?? null,
        backstory: input.backstory,
        portraitUrl: input.portraitUrl,
        weaknesses: input.weaknesses,
        resistances,
        restraint: input.restraint ?? current.restraint,
        // Whatever they asked for before is on this sheet now, or no longer wanted.
        ...(scale !== current.stats.scale && { scaleBy: "SHEET" }),
        ...(beyondPlayers(scale) !== beyondPlayers(current.stats.scale) && { unranked: beyondPlayers(scale) }),
        scaleAsk: null,
        scaleAskWhy: null,
        scaleAskAt: null,
        approved: false,
        moderationStatus: "PENDING",
        modComment: null,
        submittedAt: new Date(),
        abilities: { create: abilityRows(input) },
        cosmetics: { create: await ownedCosmetics(tx, viewer.id, input.cosmetics) },
      },
    });
  });
  queueChanged();
  return { id };
}

/** Admins only. Sets the attributes to anything they like: no point cap, no ceiling, no review. */
export async function setAttributes(viewer: Viewer, id: string, stats: StatBlock) {
  const { character, saved } = await db.$transaction(async (tx) => {
    const character = await tx.character.findUnique({ where: { id }, include: { stats: true, combatants: { where: busyWith(id, ["ACTIVE"]), take: 1 } } });
    if (!character?.stats) throw new ApiError(404, "That character does not exist.");
    // How strong an NPC can be follows from the characters of their player. Staff change the forum's on the sheet itself.
    if (character.isNpc) throw new ApiError(400, "The points of an NPC are changed on their sheet.");
    if (character.combatants.length > 0) throw new ApiError(409, `${character.name} is in a fight. Finish it, or end it from the thread, before changing the attributes.`);
    const saved = await saveStats(tx, id, stats, await getRanks(tx));
    const before = pickStats(character.stats);
    const changes = ATTRIBUTE_KEYS.filter((k) => before[k] !== stats[k]).map((k) => `${ATTRIBUTES[k].label} ${before[k]} to ${stats[k]}`);
    await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "CHARACTER", targetId: id, action: "SET_STATS", comment: changes.join(", ") || "No change" } });
    return { character, saved };
  });
  if (character.userId !== viewer.id) await notify(character.userId, { type: "MODERATION", title: `${character.name}’s attributes were changed`, body: `${viewer.username} set them to ${saved.total} points in all.`, href: `/characters/${id}` });
  return { total: saved.total, rank: saved.rank };
}

/** Admins only. Takes a character or any NPC out of the ranking, or puts them back. Nothing on the sheet changes. */
export async function setRanked(viewer: Viewer, id: string, ranked: boolean) {
  const character = await db.character.findUnique({ where: { id }, select: { name: true, alias: true, userId: true, isNpc: true, isSystemNpc: true, stats: { select: { scale: true } } } });
  if (!character) throw new ApiError(404, "That character does not exist.");
  if (ranked && character.stats && beyondPlayers(character.stats.scale)) throw new ApiError(409, `${character.alias || character.name} is ${scaleName(character.stats.scale)}, and nobody that big has a place in the ranking. Give them a smaller scale first.`);
  const changed = await db.$transaction(async (tx) => {
    const { count } = await tx.character.updateMany({ where: { id, unranked: ranked }, data: { unranked: !ranked } });
    if (count > 0) await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "CHARACTER", targetId: id, action: ranked ? "RANK" : "UNRANK" } });
    return count > 0;
  });
  // The forum’s NPCs belong to nobody in particular, so there is nobody to tell.
  if (changed && !character.isSystemNpc && character.userId !== viewer.id)
    await notify(character.userId, {
      type: "MODERATION",
      title: `${character.alias || character.name} is ${ranked ? "back in" : "now beyond"} the ranking`,
      body: character.isNpc
        ? `${ranked ? "They stand between the others on the roster again." : "An admin moved them out of the main list on the roster."} Nothing on their sheet has changed.`
        : ranked
          ? "They have a place among the other characters again."
          : "Some characters are too big to compare. They keep their stats, and no longer take up a place.",
      href: `/characters/${id}`,
    });
  return { ranked };
}

export async function equipCosmetic(viewer: Viewer, characterId: string, itemId: string, equipped: boolean) {
  return db.$transaction(async (tx) => {
    await lockPlayer(tx, viewer.id);
    const character = await tx.character.findFirst({ where: { id: characterId, droppedAt: null, ...mayKeep(viewer) }, select: { id: true } });
    if (!character) throw new ApiError(404, "That character does not exist.");
    const [cosmetic] = await ownedCosmetics(tx, viewer.id, [itemId]);
    await tx.characterCosmetic.deleteMany({ where: { characterId, type: cosmetic.type } });
    if (equipped) await tx.characterCosmetic.create({ data: { characterId, ...cosmetic } });
    return { slot: cosmetic.type, equipped };
  });
}

/** The main team first. They are all written again, so that no two ever hold the same place. */
export async function saveTeams(tx: Tx, characterId: string, factionIds: string[]) {
  recountSoon();
  const held = await tx.factionMember.findMany({ where: { characterId } });
  const real = await tx.faction.findMany({ where: { id: { in: factionIds } }, select: { id: true } });
  await tx.factionMember.deleteMany({ where: { characterId } });
  // A sheet can wait as a draft for so long that a team on it is gone.
  const teams = factionIds.filter((id) => real.some((f) => f.id === id));
  await tx.factionMember.createMany({ data: teams.map((factionId, place) => ({ characterId, factionId, place, joinedAt: held.find((m) => m.factionId === factionId)?.joinedAt })) });
}

/** Joins or leaves one team, or makes it the main one. The others stay as they are, whatever the page they pressed it on knew about them. */
export async function setTeam(viewer: Viewer, characterId: string, factionId: string, move: TeamMove) {
  return db.$transaction(async (tx) => {
    await lockPlayer(tx, viewer.id);
    const character = await tx.character.findFirst({ where: { id: characterId, ...mayKeep(viewer) }, include: { memberships: { orderBy: byPlace } } });
    if (!character) throw new ApiError(404, "That character does not exist.");
    if (!character.approved) throw new ApiError(409, `${character.name} has to be approved first.`);
    if (move !== "leave" && !(await tx.faction.findUnique({ where: { id: factionId } }))) throw new ApiError(404, "That faction does not exist.");
    const teams = moveTeam(character.memberships.map((m) => m.factionId), factionId, move);
    if (teams.length > MOST_TEAMS) throw new ApiError(409, `${character.name} is on five teams already. Leave one first.`);
    await saveTeams(tx, characterId, teams);
    return { factionIds: teams };
  });
}

/** The choices the character form offers: canon slots, the free original and OC tokens, cosmetics this player owns, and every faction. */
export async function characterFormData(userId: string, characterId?: string) {
  const [allowed, inventory, factions] = await Promise.all([
    allowance(db, userId, characterId),
    db.inventory.findMany({ where: { userId, item: { cosmeticType: { in: ["OUTFIT", "EMBLEM", "WEAPON"] } } }, include: { item: true }, orderBy: { createdAt: "asc" } }),
    db.faction.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, color: true } }),
  ]);
  return {
    owned: inventory.map((i) => ({ id: i.itemId, name: i.item.name, type: i.item.cosmeticType as "OUTFIT" | "EMBLEM" | "WEAPON", design: i.item.design as Record<string, string> })),
    factions,
    allowed,
  };
}
