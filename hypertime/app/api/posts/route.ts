import { ApiError, readBody, route } from "@/lib/api";
import { createPost } from "@/lib/forum";
import { takeToken } from "@/lib/rate-limit";
import { postSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route(async (req) => {
  const viewer = await requireViewer();
  const input = await readBody(req, postSchema);
  if (!takeToken(`post:${viewer.id}`, 20, 5 * 60_000)) throw new ApiError(429, "You are posting very quickly. Take a breath and try again in a few minutes.");
  return createPost(viewer, input);
});
