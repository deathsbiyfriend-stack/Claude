import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { setFaction } from "@/lib/characters";
import { requireMember } from "@/lib/viewer";

export const PUT = route<RouteContext<"/api/characters/[id]/faction">>(async (req, { params }) => {
  const viewer = await requireMember();
  const { factionId } = await readBody(req, z.object({ factionId: z.uuid().nullable() }));
  return setFaction(viewer, uuidOr404((await params).id), factionId);
});
