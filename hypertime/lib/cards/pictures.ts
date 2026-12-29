import { ApiError } from "../api";
import { db } from "../db";
import { mayKeep } from "../npcs/filters";
import type { Viewer } from "../roles";
import { removeImage, storeImage } from "../uploads";
import { LIMITS } from "./design";

/** How many pictures one character can keep, and how small one may be. */
export const MOST_PICTURES = 12;
export const LEAST_PIXELS = 128;
const FORMATS = ["jpeg", "png", "webp", "gif", "heif"];

const own = (viewer: Viewer, characterId: string) => ({ id: characterId, droppedAt: null, ...mayKeep(viewer) });

/** Shows at once. A moderator can take it down afterwards: see lib/cards/moderate.ts. */
export async function addPicture(viewer: Viewer, characterId: string, file: File, alt: string) {
  const character = await db.character.findFirst({ where: own(viewer, characterId), select: { name: true, _count: { select: { pictures: true } } } });
  if (!character) throw new ApiError(404, "That character does not exist.");
  if (character._count.pictures >= MOST_PICTURES) throw new ApiError(409, `${character.name} has ${MOST_PICTURES} pictures, which is the most that fits. Delete one first.`);
  const stored = await storeImage(file, "card", ({ format, width, height }) => {
    if (!FORMATS.includes(format)) throw new ApiError(415, "Use a JPEG, PNG or WebP picture.");
    if (Math.max(width, height) < LEAST_PIXELS) throw new ApiError(422, `That picture is ${width} by ${height} pixels. It needs at least ${LEAST_PIXELS} on its longest side.`);
  });
  const picture = await db.cardPicture.create({ data: { characterId, file: stored.url, width: stored.width, height: stored.height, blur: stored.blur, alt: alt.trim().slice(0, LIMITS.alt), moderationStatus: "APPROVED" } });
  return { id: picture.id, src: picture.file, width: picture.width, height: picture.height, alt: picture.alt, blur: picture.blur, status: picture.moderationStatus, comment: null };
}

export async function describePicture(viewer: Viewer, characterId: string, id: string, alt: string) {
  const { count } = await db.cardPicture.updateMany({ where: { id, characterId, character: own(viewer, characterId) }, data: { alt } });
  if (count === 0) throw new ApiError(404, "That picture is gone.");
}

export async function deletePicture(viewer: Viewer, characterId: string, id: string) {
  const picture = await db.cardPicture.findFirst({ where: { id, characterId, character: own(viewer, characterId) } });
  if (!picture) throw new ApiError(404, "That picture is already gone.");
  await db.cardPicture.delete({ where: { id } });
  await removeImage(picture.file);
}

/** Files are not part of the database's own cleaning up, so they are removed by hand when a whole character goes. */
export async function pictureFiles(characterId: string) {
  return (await db.cardPicture.findMany({ where: { characterId }, select: { file: true } })).map((p) => p.file);
}
