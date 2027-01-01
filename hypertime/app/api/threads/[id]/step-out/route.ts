import { readBody, route, uuidOr404 } from "@/lib/api";
import { stepOutSchema } from "@/lib/schemas";
import { stepOut } from "@/lib/threads/scene";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/threads/[id]/step-out">>(async (req, { params }) => {
  const viewer = await requireMember();
  const { characterId, out } = await readBody(req, stepOutSchema);
  return stepOut(viewer, uuidOr404((await params).id), characterId, out);
});
