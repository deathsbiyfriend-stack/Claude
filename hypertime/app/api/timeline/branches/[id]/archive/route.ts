import { route, uuidOr404 } from "@/lib/api";
import { archiveBranch, assertAwake } from "@/lib/timeline/events";
import { requireViewer } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/timeline/branches/[id]/archive">>(async (_, { params }) => {
  const viewer = await requireViewer();
  assertAwake(viewer);
  return archiveBranch(viewer, uuidOr404((await params).id));
});
