import type { NextRequest } from "next/server";
import { ApiError } from "./api";
import { takeToken } from "./rate-limit";
import type { Viewer } from "./roles";
import { CLIP } from "./phone/words";
import { MAX_BYTES } from "./uploads";

/** Reads one uploaded picture out of a request, with the limits that go for every kind of upload. */
export async function readUpload(req: NextRequest, viewer: Viewer): Promise<{ file: File; form: FormData }> {
  // One player should not be able to fill the forum's storage in an afternoon.
  if (viewer.role !== "ADMIN" && !takeToken(`upload:${viewer.id}`, 20, 60 * 60_000)) throw new ApiError(429, "You have uploaded a lot of images this hour. Try again later.");
  // Refuse by declared size first, so an oversized body is never read into memory.
  if (Number(req.headers.get("content-length") ?? Infinity) > MAX_BYTES + 64 * 1024) throw new ApiError(413, "Images can be at most 6 MB.");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File) || file.size === 0) throw new ApiError(422, "Choose an image to upload.");
  return { file, form };
}

/** Reads a clip and its cover. The browser has made it small already, so anything larger than that is not read at all. */
export async function readClip(req: NextRequest, viewer: Viewer): Promise<{ film: File; cover: File | null }> {
  if (viewer.role !== "ADMIN" && !takeToken(`upload:${viewer.id}`, 20, 60 * 60_000)) throw new ApiError(429, "You have uploaded a lot this hour. Try again later.");
  if (Number(req.headers.get("content-length") ?? Infinity) > CLIP.bytes + 2 * 1024 * 1024) throw new ApiError(413, `A video can be at most ${CLIP.bytes / 1024 / 1024} MB.`);
  const form = await req.formData().catch(() => null);
  const [film, cover] = [form?.get("file"), form?.get("cover")];
  if (!(film instanceof File) || film.size === 0) throw new ApiError(422, "Choose a video to upload.");
  return { film, cover: cover instanceof File && cover.size > 0 ? cover : null };
}
