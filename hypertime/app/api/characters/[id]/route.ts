import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { getCharacter, updateCharacter, withdrawCharacter } from "@/lib/characters";
import { characterSchema } from "@/lib/schemas";
import { getViewer, requireViewer } from "@/lib/viewer";

type Ctx = RouteContext<"/api/characters/[id]">;

export const GET = route<Ctx>(async (_req, { params }) => {
  const character = await getCharacter(uuidOr404((await params).id), await getViewer());
  if (!character) throw new ApiError(404, "That character does not exist.");
  return { character };
});

export const PATCH = route<Ctx>(async (req, { params }) => updateCharacter(await requireViewer(), uuidOr404((await params).id), await readBody(req, characterSchema)));

export const DELETE = route<Ctx>(async (_req, { params }) => withdrawCharacter(await requireViewer(), uuidOr404((await params).id)));
