import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { placeScene } from "@/lib/atlas/scenes";
import { db } from "@/lib/db";
import { pinThread } from "@/lib/moderation";
import { threadPatchSchema } from "@/lib/schemas";
import { checkSong } from "@/lib/song-check";
import { getThread } from "@/lib/thread-view";
import { getViewer, isMod, requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/threads/[id]">;

export const GET = route<Ctx>(async (_req, { params }) => {
  const thread = await getThread(uuidOr404((await params).id), await getViewer());
  if (!thread) throw new ApiError(404, "That thread does not exist.");
  return { thread };
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const viewer = await requireMember();
  const id = uuidOr404((await params).id);
  const { themeSongUrl, pinned, locationRegionId, locationPinId } = await readBody(req, threadPatchSchema);
  const thread = await db.thread.findUnique({ where: { id }, select: { authorId: true } });
  if (!thread) throw new ApiError(404, "That thread does not exist.");

  if (themeSongUrl !== undefined) {
    if (thread.authorId !== viewer.id && !isMod(viewer)) throw new ApiError(403, "Only the thread's author can change its theme song.");
    await checkSong(themeSongUrl);
    await db.thread.update({ where: { id }, data: { themeSongUrl: themeSongUrl || null } });
  }
  if (locationRegionId !== undefined) await placeScene(viewer, id, locationRegionId, locationPinId);
  if (pinned !== undefined) {
    if (!isMod(viewer)) throw new ApiError(403, "Only moderators can pin threads.");
    return pinThread(viewer, id, pinned);
  }
});
