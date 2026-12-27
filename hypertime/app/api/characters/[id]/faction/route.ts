import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { setTeam } from "@/lib/characters";
import { TEAM_MOVES } from "@/lib/teams";
import { requireMember } from "@/lib/viewer";

export const PUT = route<RouteContext<"/api/characters/[id]/faction">>(async (req, { params }) => {
  const viewer = await requireMember();
  const { factionId, move } = await readBody(req, z.object({ factionId: z.uuid(), move: z.enum(TEAM_MOVES) }));
  return setTeam(viewer, uuidOr404((await params).id), factionId, move);
});
