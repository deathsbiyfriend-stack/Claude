import { readBody, route, uuidOr404 } from "@/lib/api";
import { equipCosmetic } from "@/lib/characters";
import { equipSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/characters/[id]/loadout">>(async (req, { params }) => {
  const viewer = await requireViewer();
  const { itemId, equipped } = await readBody(req, equipSchema);
  return equipCosmetic(viewer, uuidOr404((await params).id), itemId, equipped);
});
