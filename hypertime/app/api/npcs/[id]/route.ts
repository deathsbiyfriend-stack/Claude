import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { getCharacter } from "@/lib/characters";
import { deleteNpc, updateNpc } from "@/lib/npcs/cast";
import { npcDeleteSchema, npcSchema } from "@/lib/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/npcs/[id]">;

export const GET = route<Ctx>(async (_req, { params }) => {
  const npc = await getCharacter(uuidOr404((await params).id), await getViewer());
  if (!npc?.isNpc) throw new ApiError(404, "That NPC does not exist.");
  return { npc };
});

export const PATCH = route<Ctx>(async (req, { params }) => updateNpc(await requireMember(), uuidOr404((await params).id), await readBody(req, npcSchema)));

/** They can be brought back for a while: see ./restore. */
export const DELETE = route<Ctx>(async (req, { params }) => {
  const viewer = await requireMember();
  const { reason } = await readBody(req, npcDeleteSchema);
  return deleteNpc(viewer, uuidOr404((await params).id), reason ?? null);
});
