import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import { notify } from "../notify";
import type { Viewer } from "../roles";
import { calledBy } from "./view";

/** Words go up without a review, and so do the pictures of players with a good record. This takes either one back down. */
export async function cleanCard(viewer: Viewer, characterId: string, { reason, pictures, words }: { reason: string; pictures: string[]; words: boolean }) {
  const character = await db.character.findUnique({ where: { id: characterId }, select: { id: true, name: true, alias: true, userId: true, looks: { select: { id: true, design: true } } } });
  if (!character) throw new ApiError(404, "That character does not exist.");
  await db.$transaction(async (tx) => {
    if (pictures.length > 0) {
      const { count } = await tx.cardPicture.updateMany({ where: { id: { in: pictures }, characterId, moderationStatus: { not: "DENIED" } }, data: { moderationStatus: "DENIED", modComment: reason } });
      if (count === 0) throw new ApiError(409, "Those pictures are already down.");
      await tx.user.update({ where: { id: character.userId }, data: { pictureDeniedAt: new Date() } });
    }
    if (words) for (const { id, design } of character.looks) await tx.cardLook.update({ where: { id }, data: { design: { ...(design as object), title: "", status: "", quote: "", song: "" } } });
  });
  await audit(viewer.id, { targetType: "CHARACTER", targetId: characterId, action: "CLEAN_CARD", comment: reason });
  const gone = [pictures.length > 0 && (pictures.length === 1 ? "a picture" : `${pictures.length} pictures`), words && "the words"].filter(Boolean).join(" and ");
  if (character.userId !== viewer.id) await notify(character.userId, { type: "MODERATION", title: `A moderator took ${gone} off ${calledBy(character)}’s card`, body: reason, href: `/characters/${characterId}/card` });
}
