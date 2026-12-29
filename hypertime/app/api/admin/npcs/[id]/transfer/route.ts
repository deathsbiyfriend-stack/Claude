import { readBody, route, uuidOr404 } from "@/lib/api";
import { moveNpc } from "@/lib/npcs/office";
import { npcMoveSchema } from "@/lib/schemas";
import { requireAdmin } from "@/lib/viewer";

/** To another player, or to the forum. For an NPC whose player is gone, this is how somebody else adopts them. */
export const POST = route<RouteContext<"/api/admin/npcs/[id]/transfer">>(async (req, { params }) => {
  const viewer = await requireAdmin();
  const { to } = await readBody(req, npcMoveSchema);
  return moveNpc(viewer, uuidOr404((await params).id), to);
});
