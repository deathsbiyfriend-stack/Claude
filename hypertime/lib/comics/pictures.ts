import type { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { queueChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import { readUpload } from "../upload-request";
import { removeImage, storeImage } from "../uploads";
import type { ComicPictureUse, ModerationStatus } from "../../generated/prisma/enums";
import { trustedWithComics } from "./access";

/** Pictures for covers, splash pages, pin-ups, ads, the soapbox and imprints. One place, one set of rules. */
export type PictureView = { id: string; src: string; width: number; height: number; alt: string; blur: string; status: ModerationStatus; comment: string | null };
export const pictureSelect = { id: true, ownerId: true, file: true, width: true, height: true, alt: true, blur: true, moderationStatus: true, modComment: true } as const;
type Row = { id: string; ownerId: string; file: string; width: number; height: number; alt: string; blur: string; moderationStatus: ModerationStatus; modComment: string | null };

/** The picture, if this reader may see it: others wait until a moderator has. */
export function showPicture(row: Row | null | undefined, viewer: Pick<Viewer, "id" | "role"> | null): PictureView | null {
  if (!row) return null;
  const privileged = viewer?.id === row.ownerId || isMod(viewer);
  if (row.moderationStatus !== "APPROVED" && !privileged) return null;
  return { id: row.id, src: row.file, width: row.width, height: row.height, alt: row.alt, blur: row.blur, status: row.moderationStatus, comment: privileged ? row.modComment : null };
}

/** The least a picture may measure, in pixels, before it looks bad on a page. */
const LEAST: Record<ComicPictureUse, { width: number; height: number }> = { COVER: { width: 650, height: 650 }, SPLASH: { width: 650, height: 500 }, PIN_UP: { width: 600, height: 600 }, AD: { width: 400, height: 250 }, SOAPBOX: { width: 200, height: 200 }, LOGO: { width: 100, height: 60 } };
const fields = z.object({ use: z.enum(["COVER", "SPLASH", "PIN_UP", "AD", "SOAPBOX", "LOGO"]), alt: z.string().trim().max(200).default("") });
const MOST = 150;

export async function uploadPicture(req: NextRequest, viewer: Viewer) {
  const { file, form } = await readUpload(req, viewer);
  const { use, alt } = fields.parse({ use: form.get("use"), alt: form.get("alt") ?? "" });
  return addPicture(viewer, file, use, alt);
}
export async function addPicture(viewer: Viewer, file: File, use: ComicPictureUse, alt = "") {
  if ((await db.comicPicture.count({ where: { ownerId: viewer.id } })) >= MOST) throw new ApiError(409, `You have ${MOST} pictures for comics already. Pictures you no longer use are cleared away after a week.`);
  const least = LEAST[use];
  const stored = await storeImage(file, use === "LOGO" ? "logo" : "comic", ({ width, height }) => {
    if (width < least.width || height < least.height) throw new ApiError(422, `This picture is ${width} by ${height} pixels. It needs at least ${least.width} by ${least.height}, or it will look blurred.`);
  });
  const trusted = await trustedWithComics(db, viewer);
  const { url, ...rest } = stored;
  const row = await db.comicPicture.create({ data: { ownerId: viewer.id, use, file: url, ...rest, alt, moderationStatus: trusted ? "APPROVED" : "PENDING" }, select: pictureSelect });
  if (!trusted) queueChanged();
  return showPicture(row, viewer)!;
}

/** Somebody's own picture, for putting it somewhere. One that was turned down cannot go anywhere. */
export async function ownPicture(tx: Tx | typeof db, viewer: Viewer, id: string | null | undefined) {
  if (!id) return null;
  const row = await tx.comicPicture.findUnique({ where: { id }, select: pictureSelect });
  if (!row || (row.ownerId !== viewer.id && viewer.role !== "ADMIN")) throw new ApiError(404, "That picture is not one of yours.");
  if (row.moderationStatus === "DENIED") throw new ApiError(409, "A moderator sent that picture back. Choose another one.");
  return row;
}

const nowhere = { covers: { none: {} }, splashes: { none: {} }, pinUps: { none: {} }, ads: { none: {} }, imprints: { none: {} }, soapboxes: { none: {} } };
/** Lets go of pictures that nothing has used for a week. */
export async function sweepPictures(now = new Date()) {
  const old = await db.comicPicture.findMany({ where: { updatedAt: { lt: new Date(now.getTime() - 7 * 24 * 60 * 60_000) }, ...nowhere }, select: { id: true, file: true }, take: 200 });
  for (const p of old) {
    const { count } = await db.comicPicture.deleteMany({ where: { id: p.id, ...nowhere } });
    if (count > 0) await removeImage(p.file);
  }
  return old.length;
}
