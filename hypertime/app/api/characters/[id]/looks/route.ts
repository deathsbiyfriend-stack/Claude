import { readBody, route, uuidOr404 } from "@/lib/api";
import { lookSchema, saveLook } from "@/lib/cards/cards";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/characters/[id]/looks">>(async (req, { params }) => {
  const viewer = await requireMember();
  return saveLook(viewer, uuidOr404((await params).id), null, await readBody(req, lookSchema));
});
