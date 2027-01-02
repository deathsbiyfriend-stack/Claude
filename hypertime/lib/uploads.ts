import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "./api";
import { db } from "./db";

export const MAX_BYTES = 6 * 1024 * 1024;
/** Set UPLOAD_DIR to keep images in a folder. Without it they go in the database. */
export const uploadDir = () => (process.env.UPLOAD_DIR ? path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR) : null);

/** Pictures in posts and on cards keep their shape. Everything else is cropped to the frame it is shown in. */
const SIZES = {
  portrait: { width: 720, height: 960, fit: "cover" },
  avatar: { width: 320, height: 320, fit: "cover" },
  board: { width: 960, height: 600, fit: "cover" },
  banner: { width: 1600, height: 600, fit: "cover" },
  post: { width: 1200, height: 1200, fit: "inside" },
  card: { width: 1200, height: 1200, fit: "inside" },
  phone: { width: 1080, height: 1080, fit: "inside" },
  wallpaper: { width: 720, height: 1280, fit: "cover" },
  comic: { width: 1300, height: 1950, fit: "inside" },
  logo: { width: 420, height: 420, fit: "inside" },
  print: { width: 1000, height: 1500, fit: "cover" },
} as const;
export type UploadKind = keyof typeof SIZES;
/** What anybody may upload by itself. Pictures for cards, phones and comics have rules of their own: see lib/cards/pictures.ts, lib/phone/images.ts and lib/comics/pictures.ts. */
export const UPLOAD_KINDS = Object.keys(SIZES).filter((k) => !["card", "phone", "wallpaper", "comic", "logo", "print"].includes(k)) as [UploadKind, ...UploadKind[]];

/** A database that runs out of disk takes the whole forum down with it, so pictures stop well before that. */
const LIMIT_MB = Number(process.env.PICTURE_LIMIT_MB) || 250;

/** How much of the database pictures take up. Null when they are kept in a folder instead. Videos have a limit of their own: see lib/clips.ts. */
export async function pictureSpace(): Promise<{ usedMb: number; limitMb: number } | null> {
  if (uploadDir()) return null;
  const [{ bytes }] = await db.$queryRaw<{ bytes: bigint }[]>`SELECT coalesce(sum(octet_length(data)), 0)::bigint AS bytes FROM uploads WHERE name LIKE '%.webp'`;
  return { usedMb: Number(bytes) / 1024 / 1024, limitMb: LIMIT_MB };
}

/**
 * Decodes the upload and writes a fresh WebP. Re-encoding drops metadata such as GPS position and
 * rejects anything that is not really an image, whatever its file name says.
 */
export async function storeImage(file: File, kind: UploadKind, check?: (found: { format: string; width: number; height: number }) => void): Promise<{ url: string; width: number; height: number; blur: string }> {
  if (file.size > MAX_BYTES) throw new ApiError(413, "Images can be at most 6 MB.");
  const space = await pictureSpace();
  if (space && space.usedMb >= space.limitMb) throw new ApiError(507, "The forum has run out of room for pictures. Let an admin know.");
  let output: { data: Buffer; info: { width: number; height: number } };
  try {
    const input = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 });
    if (check) {
      const { format, width = 0, height = 0 } = await input.metadata();
      check({ format: format ?? "", width, height });
    }
    output = await input
      .rotate()
      .resize({ ...SIZES[kind], position: "attention", withoutEnlargement: SIZES[kind].fit === "inside" })
      .webp({ quality: kind === "post" || kind === "phone" ? 80 : 86 })
      .toBuffer({ resolveWithObject: true });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(415, "That file could not be read as an image. Use a JPEG, PNG, WebP or GIF.");
  }
  const name = `${randomUUID()}.webp`;
  const folder = uploadDir();
  if (folder) {
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, name), output.data);
  } else {
    await db.upload.create({ data: { name, data: new Uint8Array(output.data) }, select: { name: true } });
  }
  const small = await sharp(output.data).resize(16, 16, { fit: "inside" }).webp({ quality: 40 }).toBuffer();
  return { url: `/api/files/${name}`, width: output.info.width, height: output.info.height, blur: `data:image/webp;base64,${small.toString("base64")}` };
}

const NAME = /^[a-f0-9-]{36}\.webp$/;
const STORED = /^[a-f0-9-]{36}\.(webp|mp4|webm)$/;
/** Takes a stored picture or video away for good. Anything that is not one of ours is left alone. */
export async function removeImage(url: string) {
  const name = url.replace("/api/files/", "");
  if (!STORED.test(name)) return;
  const folder = uploadDir();
  if (folder) await rm(path.join(folder, name), { force: true });
  else await db.upload.deleteMany({ where: { name } });
}

export async function readImage(name: string): Promise<Uint8Array | null> {
  if (!NAME.test(name)) return null;
  const folder = uploadDir();
  if (folder) return readFile(path.join(folder, name)).catch(() => null);
  return (await db.upload.findUnique({ where: { name }, select: { data: true } }))?.data ?? null;
}
