import { pictureFiles } from "./cards/pictures";
import { removeImage } from "./uploads";
import { ApiError } from "./api";
import { recountSoon } from "./atlas/territory";
import { returnToken } from "./characters";
import { endFight } from "./combat";
import { busyWith } from "./fighters";
import { leaveFights } from "./leave-fights";
import { lockPlayer } from "./boosters/purse";
import { db, type Tx } from "./db";
import { coinsChanged } from "./economy";
import { returnWelcome } from "./forum";
import { leaveRegistry } from "./immunity";
import { audit } from "./moderation";
import { notify, queueChanged } from "./notify";
import { settlePhone } from "./phone/accounts";
import { phoneFiles } from "./phone/images";
import type { Viewer } from "./roles";

/**
 * Ends a claim, and says so on the announcements page. The update only matches a character who is still
 * claimed, so a player dropping and a moderator rejecting at the same moment make one notice, not two.
 * The name is the one a moderator approved: this is public at once, and an edit may still be unread.
 */
async function endClaim(tx: Tx, character: { id: string; claimedAs: string | null; kind: "CANON" | "ORIGINAL"; user: { username: string } }, authorId: string) {
  const name = character.claimedAs;
  const { count } = await tx.character.updateMany({ where: { id: character.id, claimedAs: { not: null } }, data: { claimedAs: null } });
  if (!name || count === 0) return false;
  await tx.announcement.create({
    data: {
      authorId,
      characterId: character.id,
      dropped: name,
      ...(character.kind === "CANON"
        ? { title: `${name} is free to claim`, content: `Last played by ${character.user.username}.` }
        : { title: `${name} has left the story`, content: `Created and played by ${character.user.username}.` }),
    },
  });
  return true;
}

/**
 * A player gives a character up. One who was never in play is deleted. Otherwise the row stays for the
 * threads they are in, and only stops being anyone's: off the roster, out of the slots, no more posts.
 */
export async function dropCharacter(viewer: Viewer, id: string) {
  const character = await db.character.findUnique({
    where: { id },
    include: { user: { select: { username: true } }, _count: { select: { posts: true, combatants: true } }, combatants: { where: busyWith(id), take: 1 } },
  });
  if (!character || character.userId !== viewer.id || character.droppedAt || character.isNpc) throw new ApiError(404, "That character does not exist.");
  if (character.combatants.length > 0) throw new ApiError(409, `${character.name} is in a fight. Finish it, yield, or leave it first.`);

  const unused = !character.claimedAs && character._count.posts === 0 && character._count.combatants === 0;
  const files = unused ? [...(await pictureFiles(id)), ...(await phoneFiles(id))] : [];
  const lost = await db.$transaction(async (tx) => {
    await lockPlayer(tx, viewer.id);
    if (unused) {
      // It may have been approved once, before a moderator took that back.
      const lost = await returnWelcome(tx, character);
      // Of two clicks at once, only one gets past this and returns the token.
      await tx.character.delete({ where: { id } });
      await returnToken(tx, character);
      return lost;
    }
    // Someone dropped while approved keeps that status, which is what leaves their page open to everyone.
    await tx.character.update({ where: { id }, data: { droppedAt: new Date(), approved: false, moderationStatus: character.approved ? "APPROVED" : "DENIED" } });
    await tx.factionMember.deleteMany({ where: { characterId: id } });
    await leaveRegistry(tx, id, viewer.id, "Left the story");
    await endClaim(tx, character, viewer.id);
    return returnWelcome(tx, character);
  });
  if (lost > 0) coinsChanged(viewer.id);
  if (!unused) await leaveFights([id]);
  recountSoon();
  await settlePhone(id);
  await Promise.all(files.map(removeImage));
  queueChanged();
  return { deleted: unused, lost };
}

/** A moderator takes back an approval. The player keeps the sheet, and can fix it and send it in again. */
export async function rejectCharacter(viewer: Viewer, id: string, reason: string) {
  const character = await db.character.findUnique({
    where: { id },
    include: { user: { select: { username: true, role: true } }, combatants: { where: { encounter: { kind: "DUEL", status: { in: ["ACTIVE", "CHALLENGED"] } } }, select: { encounterId: true } } },
  });
  if (!character || character.droppedAt) throw new ApiError(404, "That character no longer exists.");
  if (viewer.role !== "ADMIN" && character.userId === viewer.id) throw new ApiError(403, "Ask another moderator to decide on your own character.");
  if (viewer.role !== "ADMIN" && character.user.role === "ADMIN") throw new ApiError(403, "Only an admin can reject an admin’s character.");

  await db.$transaction(async (tx) => {
    // An NPC has no claim to end. Their player has to earn it again that the next one goes up by itself.
    const taken = character.isNpc ? character.approved : await endClaim(tx, character, viewer.id);
    if (character.isNpc && taken) await tx.user.update({ where: { id: character.userId }, data: { npcDeniedAt: new Date() } });
    if (!taken) throw new ApiError(409, `${character.name} is not approved, so there is nothing to take back.`);
    await leaveRegistry(tx, id, viewer.id, "The character was rejected");
    await tx.character.update({ where: { id }, data: { approved: false, moderationStatus: "DENIED", modComment: reason } });
  });
  recountSoon();
  await settlePhone(id);
  for (const fight of character.combatants) await endFight(viewer, fight.encounterId).catch((error) => void (error instanceof ApiError || console.error(error)));
  await leaveFights([id]);
  await audit(viewer.id, { targetType: "CHARACTER", targetId: id, action: "REJECT", comment: reason });
  if (character.userId !== viewer.id) await notify(character.userId, { type: "MODERATION", title: `${character.name} was rejected`, body: reason, href: `/characters/${id}` });
  queueChanged();
}

const noticeInclude = {
  author: { select: { username: true } },
  character: { select: { id: true, name: true, alias: true, kind: true, portraitUrl: true, moderationStatus: true } },
} as const;

/** Notices about dropped characters, each with whoever has claimed that name since. */
async function withClaims<T extends { character: { name: string; kind: string } | null }>(notices: T[]) {
  const names = notices.flatMap((n) => (n.character?.kind === "CANON" ? [n.character.name] : []));
  const taken = names.length === 0 ? [] : await db.character.findMany({ where: { claimedAs: { not: null }, kind: "CANON", OR: names.map((name) => ({ name: { equals: name, mode: "insensitive" as const } })) }, select: { id: true, name: true, user: { select: { username: true } } } });
  return notices.map((n) => ({ ...n, takenBy: taken.find((t) => t.name.toLowerCase() === n.character?.name.toLowerCase()) ?? null }));
}

/** The announcements page: news from the admins, and characters who were given up, newest first. */
export async function announcementFeed() {
  return withClaims(await db.announcement.findMany({ orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], take: 80, include: noticeInclude }));
}
export type Notice = Awaited<ReturnType<typeof announcementFeed>>[number];

/** Canon characters given up lately that nobody has claimed since. */
export async function freeToClaim(take = 3) {
  const notices = await withClaims(await db.announcement.findMany({ where: { dropped: { not: null }, character: { kind: "CANON" } }, orderBy: { publishedAt: "desc" }, take: 20, include: noticeInclude }));
  const seen = new Set<string>();
  const free = notices.filter((n) => {
    const again = seen.has(n.character!.name.toLowerCase());
    seen.add(n.character!.name.toLowerCase());
    return !n.takenBy && !again;
  });
  return free.slice(0, take).map((n) => ({ id: n.id, name: n.dropped!, publishedAt: n.publishedAt }));
}
