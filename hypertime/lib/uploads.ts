import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "./api";
import { db } from "./db";

export const MAX_BYTES = 6 * 1024 * 1024;
/** Set UPLOAD_DIR to keep images in a folder. Without it they go in the database. */
const dir = () => (process.env.UPLOAD_DIR ? path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR) : null);

/** Pictures in posts keep their shape. Everything else is cropped to the frame it is shown in. */
const SIZES = {
  portrait: { width: 720, height: 960, fit: "cover" },
  avatar: { width: 320, height: 320, fit: "cover" },
  board: { width: 960, height: 600, fit: "cover" },
  banner: { width: 1600, height: 600, fit: "cover" },
  post: { width: 1200, height: 1200, fit: "inside" },
} as const;
export type UploadKind = keyof typeof SIZES;
export const UPLOAD_KINDS = Object.keys(SIZES) as [UploadKind, ...UploadKind[]];

/** A database that runs out of disk takes the whole forum down with it, so pictures stop well before that. */
const LIMIT_MB = Number(process.env.PICTURE_LIMIT_MB) || 250;

/** How much of the database pictures take up. Null when they are kept in a folder instead. */
export async function pictureSpace(): Promise<{ usedMb: number; limitMb: number } | null> {
  if (dir()) return null;
  const [{ bytes }] = await db.$queryRaw<{ bytes: bigint }[]>`SELECT coalesce(sum(octet_length(data)), 0)::bigint AS bytes FROM uploads`;
  return { usedMb: Number(bytes) / 1024 / 1024, limitMb: LIMIT_MB };
}

/**
 * Decodes the upload and writes a fresh WebP. Re-encoding drops metadata such as GPS position and
 * rejects anything that is not really an image, whatever its file name says.
 */
export async function storeImage(file: File, kind: UploadKind): Promise<{ url: string; width: number; height: number }> {
  if (file.size > MAX_BYTES) throw new ApiError(413, "Images can be at most 6 MB.");
  const space = await pictureSpace();
  if (space && space.usedMb >= space.limitMb) throw new ApiError(507, "The forum has run out of room for pictures. Let an admin know.");
  let output: { data: Buffer; info: { width: number; height: number } };
  try {
    output = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ ...SIZES[kind], position: "attention", withoutEnlargement: SIZES[kind].fit === "inside" })
      .webp({ quality: kind === "post" ? 80 : 86 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new ApiError(415, "That file could not be read as an image. Use a JPEG, PNG, WebP or GIF.");
  }
  const name = `${randomUUID()}.webp`;
  const folder = dir();
  if (folder) {
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, name), output.data);
  } else {
    await db.upload.create({ data: { name, data: new Uint8Array(output.data) }, select: { name: true } });
  }
  return { url: `/api/files/${name}`, width: output.info.width, height: output.info.height };
}

export async function readImage(name: string): Promise<Uint8Array | null> {
  if (!/^[a-f0-9-]{36}\.webp$/.test(name)) return null;
  const folder = dir();
  if (folder) return readFile(path.join(folder, name)).catch(() => null);
  return (await db.upload.findUnique({ where: { name }, select: { data: true } }))?.data ?? null;
}
