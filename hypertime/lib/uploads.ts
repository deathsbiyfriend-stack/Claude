import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "./api";
import { db } from "./db";

export const MAX_BYTES = 6 * 1024 * 1024;
/** Set UPLOAD_DIR to keep images in a folder. Without it they go in the database. */
const dir = () => (process.env.UPLOAD_DIR ? path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR) : null);

const SIZES = { portrait: { width: 720, height: 960 }, avatar: { width: 320, height: 320 } } as const;
export type UploadKind = keyof typeof SIZES;

/**
 * Decodes the upload and writes a fresh WebP. Re-encoding drops metadata such as GPS position and
 * rejects anything that is not really an image, whatever its file name says.
 */
export async function storeImage(file: File, kind: UploadKind): Promise<string> {
  if (file.size > MAX_BYTES) throw new ApiError(413, "Images can be at most 6 MB.");
  let output: Buffer;
  try {
    output = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ ...SIZES[kind], fit: "cover", position: "attention" })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    throw new ApiError(415, "That file could not be read as an image. Use a JPEG, PNG, WebP or GIF.");
  }
  const name = `${randomUUID()}.webp`;
  const folder = dir();
  if (folder) {
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, name), output);
  } else {
    await db.upload.create({ data: { name, data: new Uint8Array(output) }, select: { name: true } });
  }
  return `/api/files/${name}`;
}

export async function readImage(name: string): Promise<Uint8Array | null> {
  if (!/^[a-f0-9-]{36}\.webp$/.test(name)) return null;
  const folder = dir();
  if (folder) return readFile(path.join(folder, name)).catch(() => null);
  return (await db.upload.findUnique({ where: { name }, select: { data: true } }))?.data ?? null;
}
