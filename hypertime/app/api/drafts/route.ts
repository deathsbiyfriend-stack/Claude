import { ApiError, readBody, route } from "@/lib/api";
import { draftSchema, keepDraft, loadDraft, readKey } from "@/lib/drafts";
import { takeToken } from "@/lib/rate-limit";
import { requireViewer } from "@/lib/viewer";

/** Somebody's own unfinished writing. There is no way to ask for anybody else's. */
export const GET = route(async (req) => {
  const viewer = await requireViewer();
  return { draft: await loadDraft(viewer.id, readKey(req.nextUrl.searchParams.get("key"))) };
});

export const PUT = route(async (req) => {
  const viewer = await requireViewer();
  if (!takeToken(`draft:${viewer.id}`, 90, 60_000)) throw new ApiError(429, "That is a lot of saving. It will try again in a moment.");
  const { key, data, base } = await readBody(req, draftSchema);
  return keepDraft(viewer.id, key, data, base);
});
