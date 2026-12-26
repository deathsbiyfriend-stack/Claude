import { readBody, route, uuidOr404 } from "@/lib/api";
import { setAttributes } from "@/lib/characters";
import { statsSchema } from "@/lib/schemas";
import { requireAdmin } from "@/lib/viewer";

export const PUT = route<RouteContext<"/api/admin/characters/[id]/stats">>(async (req, { params }) => {
  const viewer = await requireAdmin();
  return setAttributes(viewer, uuidOr404((await params).id), await readBody(req, statsSchema));
});
