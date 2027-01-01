import { readBody, route, uuidOr404 } from "@/lib/api";
import { partSchema } from "@/lib/schemas";
import { nudge } from "@/lib/threads/scene";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/threads/[id]/nudge">>(async (req, { params }) => {
  const viewer = await requireMember();
  return nudge(viewer, uuidOr404((await params).id), (await readBody(req, partSchema)).characterId);
});
