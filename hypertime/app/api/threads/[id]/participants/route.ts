import { ApiError, route, uuidOr404 } from "@/lib/api";
import { db } from "@/lib/db";
import { visibleThreads } from "@/lib/forum";
import { castOf } from "@/lib/threads/tracker";
import { getViewer } from "@/lib/viewer";

/** Everybody who is in the scene, in the order they came in. */
export const GET = route<RouteContext<"/api/threads/[id]/participants">>(async (_req, { params }) => {
  const [id, viewer] = [uuidOr404((await params).id), await getViewer()];
  if (!(await db.thread.findFirst({ where: { AND: [{ id }, visibleThreads(viewer)] }, select: { id: true } }))) throw new ApiError(404, "That thread does not exist.");
  return { participants: (await castOf(id, viewer?.id)).filter((m) => !m.out) };
});
