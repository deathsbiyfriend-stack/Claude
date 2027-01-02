import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { takeToken } from "../rate-limit";
import { removeImage, storeImage } from "../uploads";
import type { Me } from "./accounts";
import { pictureSelect, toPicture, type Picture } from "./view";

const DAY = 24 * 60 * 60_000;
export const SLOTS = ["PHOTO", "PHONE_WALLPAPER"] as const;
export type Slot = (typeof SLOTS)[number];
/** In nothing yet, or not any more. */
const LOOSE = { postId: null, commentId: null, statusId: null, messageId: null, threadId: null, wallpaperOf: null } satisfies Prisma.PulseImageWhereInput;

/** Saves a picture through the same door as every other picture on the forum. It waits here until something uses it. */
export async function savePhoto(me: Me, file: File, slot: Slot): Promise<Picture> {
  if (!takeToken(`phone-image:${me.userId}`, 60, DAY)) throw new ApiError(429, "That is a lot of pictures for one day. Try again tomorrow.");
  const wall = slot === "PHONE_WALLPAPER";
  const { url, ...rest } = await storeImage(file, wall ? "wallpaper" : "phone", ({ width, height }) => {
    const long = Math.max(width, height);
    if (wall && long < 640) throw new ApiError(422, `This picture is ${width} by ${height}. A wallpaper needs at least 640 pixels along its longest side.`);
    if (long < 128) throw new ApiError(422, `This picture is ${width} by ${height}. It needs at least 128 pixels along its longest side.`);
  });
  return toPicture(await db.pulseImage.create({ data: { ...rest, file: url, slot, accountId: me.id }, select: pictureSelect }));
}

export type PhotoUse = { id: string; focalX?: number; focalY?: number; alt?: string };
/** Puts somebody's own waiting pictures into what they are writing. A video can be in a post or a story, and has it to itself. */
export async function usePhotos(tx: Tx, me: Pick<Me, "id">, photos: PhotoUse[], into: { postId: string } | { commentId: string } | { statusId: string } | { messageId: string } | { threadId: string }) {
  const films = await tx.pulseImage.findMany({ where: { id: { in: photos.map((p) => p.id) }, accountId: me.id, slot: "VIDEO" }, select: { youtube: true } });
  if (films.length > 0 && photos.length > 1) throw new ApiError(422, "A post can have pictures or one video, not both.");
  if (films.length > 0 && !("postId" in into || "statusId" in into)) throw new ApiError(422, "Videos go in posts and stories.");
  if (films[0]?.youtube && "statusId" in into) throw new ApiError(422, "A story plays by itself, so its video has to come from your phone. Put the one on YouTube in a post.");
  for (const [place, { id, ...look }] of photos.entries()) {
    const { count } = await tx.pulseImage.updateMany({ where: { id, accountId: me.id, slot: { in: ["PHOTO", "VIDEO"] }, ...LOOSE }, data: { ...look, ...into, place } });
    if (count === 0) throw new ApiError(422, films.length > 0 ? "The video is gone. Add it again." : "One of the pictures is gone. Add it again.");
  }
}

/** Everything a picture has in storage: itself, and for a video the clip behind it. */
export const fileSelect = { file: true, clip: true } as const;
export const filesOf = (images: { file: string; clip: string | null }[]) => images.flatMap((i) => (i.clip ? [i.file, i.clip] : [i.file]));

/** Pictures that are part of a report stay until somebody has dealt with it, whatever happens to the thing they were in. */
async function evidence(files: string[]) {
  if (files.length === 0) return new Set<string>();
  const open = await db.phoneReport.findMany({ where: { closedAt: null }, select: { snapshot: true } });
  const text = JSON.stringify(open);
  return new Set(files.filter((f) => text.includes(f)));
}

export async function dropImages(ids: string[]) {
  const rows = await db.pulseImage.findMany({ where: { id: { in: ids } }, select: { id: true, ...fileSelect } });
  await db.pulseImage.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  await dropFiles(filesOf(rows));
}
/** Takes files away whose rows are already gone. */
export async function dropFiles(files: string[]) {
  const kept = await evidence(files);
  await Promise.all(files.filter((f) => !kept.has(f)).map(removeImage));
}
/** Every picture on a character's phone, for when the character is deleted and the rows go with them. */
export const phoneFiles = async (characterId: string) => filesOf(await db.pulseImage.findMany({ where: { account: { characterId } }, select: fileSelect }));

/** Uploaded, and then the post was never sent. A day is long enough to finish writing one. */
export async function sweepPhotos(now = new Date()) {
  const loose = await db.pulseImage.findMany({ where: { ...LOOSE, createdAt: { lt: new Date(now.getTime() - DAY) } }, select: { id: true }, take: 200 });
  await dropImages(loose.map((i) => i.id));
  return loose.length;
}
