import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { wearInThread } from "@/lib/cards/cards";
import { requireMember } from "@/lib/viewer";

const schema = z.object({ characterId: z.uuid(), lookId: z.uuid().nullable() });

/** Which look one of your characters wears in this thread. */
export const PUT = route<RouteContext<"/api/threads/[id]/look">>(async (req, { params }) => {
  const viewer = await requireMember();
  const { characterId, lookId } = await readBody(req, schema);
  await wearInThread(viewer, uuidOr404((await params).id), characterId, lookId);
});
