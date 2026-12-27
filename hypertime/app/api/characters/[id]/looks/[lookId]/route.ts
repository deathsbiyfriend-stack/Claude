import { readBody, route, uuidOr404 } from "@/lib/api";
import { deleteLook, lookSchema, saveLook } from "@/lib/cards/cards";
import { requireMember } from "@/lib/viewer";

type Context = RouteContext<"/api/characters/[id]/looks/[lookId]">;

export const PUT = route<Context>(async (req, { params }) => {
  const viewer = await requireMember();
  const { id, lookId } = await params;
  return saveLook(viewer, uuidOr404(id), uuidOr404(lookId), await readBody(req, lookSchema));
});

export const DELETE = route<Context>(async (_req, { params }) => {
  const viewer = await requireMember();
  const { id, lookId } = await params;
  await deleteLook(viewer, uuidOr404(id), uuidOr404(lookId));
});
