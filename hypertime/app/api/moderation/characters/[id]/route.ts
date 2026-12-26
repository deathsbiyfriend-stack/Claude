import { readBody, route, uuidOr404 } from "@/lib/api";
import { rejectCharacter } from "@/lib/claims";
import { rejectSchema } from "@/lib/schemas";
import { requireMod } from "@/lib/viewer";

/** Takes back the approval of a character who is already in play. */
export const DELETE = route<RouteContext<"/api/moderation/characters/[id]">>(async (req, { params }) => {
  const viewer = await requireMod();
  const { reason } = await readBody(req, rejectSchema);
  await rejectCharacter(viewer, uuidOr404((await params).id), reason);
});
