import { ApiError, route } from "@/lib/api";
import { takeToken } from "@/lib/rate-limit";
import { MAX_BYTES, storeImage } from "@/lib/uploads";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  if (!takeToken(`upload:${viewer.id}`, 20, 60 * 60_000)) throw new ApiError(429, "You have uploaded a lot of images this hour. Try again later.");
  // Refuse by declared size first, so an oversized body is never read into memory.
  if (Number(req.headers.get("content-length") ?? Infinity) > MAX_BYTES + 64 * 1024) throw new ApiError(413, "Images can be at most 6 MB.");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind") === "avatar" ? "avatar" : "portrait";
  if (!(file instanceof File) || file.size === 0) throw new ApiError(422, "Choose an image to upload.");
  return { url: await storeImage(file, kind) };
});
