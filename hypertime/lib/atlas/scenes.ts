import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import { threadChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import { directory, placeName } from "./directory";
import { checkSpot } from "./presence";

/** Sets a thread somewhere else, or nowhere. Whoever started it says so, or a moderator. */
export async function placeScene(viewer: Viewer, threadId: string, regionId: string | null, pinId: string | null | undefined) {
  const thread = await db.thread.findUnique({ where: { id: threadId }, select: { authorId: true } });
  if (!thread) throw new ApiError(404, "That thread does not exist.");
  if (thread.authorId !== viewer.id && !isMod(viewer)) throw new ApiError(403, "Only whoever started this thread can say where it is set.");
  const dir = await directory();
  const place = await checkSpot(dir, regionId, pinId);
  await db.thread.update({ where: { id: threadId }, data: { locationRegionId: place.regionId, locationPinId: place.pinId } });
  if (thread.authorId !== viewer.id) await audit(viewer.id, { targetType: "THREAD", targetId: threadId, action: "THREAD_PLACE", comment: placeName(dir, place.regionId) ?? "Nowhere" });
  threadChanged(threadId);
}
