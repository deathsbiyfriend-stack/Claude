import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { setPresence } from "@/lib/atlas/presence";
import { presenceSchema } from "@/lib/atlas/schemas";
import { personCard } from "@/lib/atlas/view";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/characters/[id]/presence">;
export const GET = route<Ctx>(async (_, { params }) => {
  const card = await personCard(uuidOr404((await params).id));
  if (!card) throw new ApiError(404, "That character does not exist.");
  return card;
});
export const PATCH = route<Ctx>(async (req, { params }) => setPresence(await requireMember(), uuidOr404((await params).id), await readBody(req, presenceSchema)));
