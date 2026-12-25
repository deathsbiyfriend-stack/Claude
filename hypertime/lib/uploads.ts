import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ApiError } from "./api";

export const MAX_BYTES = 6 * 1024 * 1024;
const dir = () => path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR || "./storage/uploads");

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
  await mkdir(dir(), { recursive: true });
  await writeFile(path.join(dir(), name), output);
  return `/api/files/${name}`;
}

export async function readImage(name: string): Promise<Buffer | null> {
  if (!/^[a-f0-9-]{36}\.webp$/.test(name)) return null;
  return readFile(path.join(dir(), name)).catch(() => null);
}
