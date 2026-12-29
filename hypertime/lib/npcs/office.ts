import { ApiError } from "../api";
import { readDesign, withoutBorrowed } from "../cards/design";
import { pictureFiles } from "../cards/pictures";
import { db } from "../db";
import { getRanks } from "../economy";
import { leaveBossFights } from "../nemesis/fights";
import { notify, queueChanged } from "../notify";
import { lockPlayer } from "../boosters/purse";
import type { Viewer } from "../roles";
import { getRank } from "../stats";
import { removeImage } from "../uploads";
import { ADRIFT } from "./filters";
import { NPC } from "./limits";
import type { Prisma } from "../../generated/prisma/client";

/** What only admins do: hand an NPC to somebody else, find the ones without a player, and erase one for good. */

const OPEN = { encounter: { status: { in: ["ACTIVE" as const, "CHALLENGED" as const] } } };
const DAY = 86_400_000;
/** A card with nothing on it that somebody has to own. */
const FREE = readDesign({});
const assertAdmin = (viewer: Viewer) => {
  if (viewer.role !== "ADMIN") throw new ApiError(403, "Only admins can do that.");
};

/** Gives an NPC to another player, or to the forum. How many they have room for does not matter: an admin decided it. */
export async function moveNpc(viewer: Viewer, id: string, to: string | null) {
  assertAdmin(viewer);
  const forForum = to === null;
  const done = await db.$transaction(async (tx) => {
    const npc = await tx.character.findUnique({
      where: { id },
      include: { user: { select: { id: true, username: true, bans: { where: { liftedAt: null, until: null }, take: 1, select: { id: true } } } }, stats: true, looks: true, combatants: { where: OPEN, take: 1, select: { id: true } } },
    });
    if (!npc?.isNpc || !npc.stats) throw new ApiError(404, "That NPC does not exist.");
    if (npc.droppedAt) throw new ApiError(409, `${npc.name} has been deleted. Bring them back first.`);
    if (npc.combatants.length > 0) throw new ApiError(409, `${npc.name} is in a fight. End it from the thread first.`);
    const next = forForum ? await tx.user.findUniqueOrThrow({ where: { id: viewer.id }, include: { bans: { take: 0 } } }) : await tx.user.findFirst({ where: { username: { equals: to, mode: "insensitive" } }, include: { bans: { where: { liftedAt: null, OR: [{ until: null }, { until: { gt: new Date() } }] }, take: 1 } } });
    if (!next) throw new ApiError(404, `There is no player called ${to}.`, { to: "Nobody has this username." });
    if (next.bans.length > 0) throw new ApiError(409, `${next.username} is banned.`, { to: "This player is banned." });
    if (forForum ? npc.isSystemNpc : next.id === npc.userId && !npc.isSystemNpc) throw new ApiError(409, forForum ? `${npc.name} already is one of the forum’s NPCs.` : `${npc.name} already belongs to ${next.username}.`, { to: "They already do." });
    await lockPlayer(tx, next.id);
    if (!forForum && (await tx.character.count({ where: { userId: next.id, isNpc: true, isSystemNpc: false, droppedAt: null, name: { equals: npc.name, mode: "insensitive" } } })))
      throw new ApiError(409, `${next.username} already has an NPC called ${npc.name}. One of them needs a different name first.`, { to: "They have one by this name." });

    await tx.character.update({ where: { id }, data: { userId: next.id, isSystemNpc: forForum } });
    // Looks are bought by players, not by characters. What the new player does not have comes off.
    if (!forForum && next.id !== npc.userId) {
      const [held, ranks] = [await tx.inventory.findMany({ where: { userId: next.id }, select: { itemId: true, item: { select: { sku: true } } } }), await getRanks(tx)];
      await tx.characterCosmetic.deleteMany({ where: { characterId: id, itemId: { notIn: held.map((h) => h.itemId) } } });
      const owned = new Set(held.flatMap((h) => h.item.sku ?? []));
      const { order } = getRank(npc.stats.total, ranks);
      for (const look of npc.looks) {
        const design = readDesign(look.design);
        const kept = withoutBorrowed(design, FREE, owned, order);
        await tx.cardLook.update({ where: { id: look.id }, data: { design: kept as unknown as Prisma.InputJsonObject } });
      }
    }
    const adopted = npc.user.bans.length > 0;
    await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "CHARACTER", targetId: id, action: adopted ? "NPC_ADOPT" : "NPC_TRANSFER", comment: `From ${npc.isSystemNpc ? "the forum" : npc.user.username} to ${forForum ? "the forum" : next.username}` } });
    return { npc, next, adopted };
  });
  const { npc, next } = done;
  // Whatever they were for one player, they are not for the next. The threat file goes with them.
  await leaveBossFights([id]);
  await db.threatFile.updateMany({ where: { characterId: id }, data: { ownerId: next.id } });
  const href = `/characters/${id}`;
  if (!npc.isSystemNpc && npc.userId !== viewer.id) await notify(npc.userId, { type: "MODERATION", title: `${npc.name} is now ${forForum ? "one of the forum’s NPCs" : `one of ${next.username}’s NPCs`}`, body: "An admin moved them. Everything they did in your threads stays as it was.", href });
  if (!forForum && next.id !== viewer.id) await notify(next.id, { type: "MODERATION", title: `${npc.name} is yours now`, body: "An admin added them to your NPCs. You can write as them, and change their sheet and card.", href });
  queueChanged();
  return { name: npc.name, to: forForum ? null : next.username };
}
/** Gone for good, with the sheet, the card and the pictures. The posts stay, and say that nobody remembers who this was. */
export async function eraseNpc(viewer: Viewer, id: string, now = new Date()) {
  assertAdmin(viewer);
  const npc = await db.character.findUnique({ where: { id }, select: { isNpc: true, name: true, droppedAt: true, user: { select: { username: true } } } });
  if (!npc?.isNpc) throw new ApiError(404, "That NPC does not exist.");
  if (!npc.droppedAt) throw new ApiError(409, `Delete ${npc.name} first. They can be erased ${NPC.restoreDays} days after that.`);
  const left = Math.ceil(NPC.restoreDays - (now.getTime() - npc.droppedAt.getTime()) / DAY);
  if (left > 0) throw new ApiError(409, `${npc.name} can still be brought back for ${left} more ${left === 1 ? "day" : "days"}. After that you can erase them.`);
  await erase(id, npc.droppedAt);
  await db.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "CHARACTER", targetId: id, action: "NPC_HARD_DELETE", comment: `${npc.name}, of ${npc.user.username}` } });
  return { name: npc.name };
}

async function erase(id: string, droppedAt: Date) {
  const files = await pictureFiles(id);
  await db.$transaction(async (tx) => {
    await tx.post.updateMany({ where: { characterId: id }, data: { characterGone: true } });
    // Only while it is still deleted, in case somebody brings them back at this very moment.
    const { count } = await tx.character.deleteMany({ where: { id, isNpc: true, droppedAt } });
    if (count === 0) throw new ApiError(409, "Somebody just brought them back.");
  });
  await Promise.all(files.map(removeImage));
}

/** Every night: NPCs that were deleted long ago and never did anything. Whoever is in a story stays for it. */
export async function sweepNpcs(now = new Date()) {
  const old = await db.character.findMany({ where: { isNpc: true, droppedAt: { lt: new Date(now.getTime() - NPC.restoreDays * DAY) }, posts: { none: {} }, combatants: { none: {} } }, take: 100, select: { id: true, droppedAt: true } });
  let swept = 0;
  for (const { id, droppedAt } of old) {
    if (await db.timelineEvent.count({ where: { characterIds: { has: id } } })) continue;
    await erase(id, droppedAt!);
    swept++;
  }
  return swept;
}

const PAGE = 100;
/** The admin's list: whoever has no player to look after them, what can be erased, and everybody else. */
export async function npcOffice(q?: string) {
  const select = { id: true, name: true, alias: true, portraitUrl: true, isSystemNpc: true, moderationStatus: true, droppedAt: true, deletionReason: true, user: { select: { username: true } }, stats: { select: { total: true, rank: true } }, _count: { select: { posts: true } } } satisfies Prisma.CharacterSelect;
  const has = q ? { contains: q, mode: "insensitive" as const } : undefined;
  const named: Prisma.CharacterWhereInput = has ? { OR: [{ name: has }, { alias: has }, { user: { username: has } }] } : {};
  const [adrift, deleted, cast, total] = await Promise.all([
    db.character.findMany({ where: { AND: [ADRIFT, named] }, orderBy: { name: "asc" }, take: PAGE, select }),
    db.character.findMany({ where: { AND: [{ isNpc: true, droppedAt: { not: null } }, named] }, orderBy: { droppedAt: "asc" }, take: PAGE, select }),
    db.character.findMany({ where: { AND: [{ isNpc: true, droppedAt: null, NOT: ADRIFT }, named] }, orderBy: [{ isSystemNpc: "desc" }, { name: "asc" }], take: PAGE, select }),
    db.character.count({ where: { isNpc: true, droppedAt: null } }),
  ]);
  return { adrift, deleted, cast, total };
}
export type NpcOffice = Awaited<ReturnType<typeof npcOffice>>;
