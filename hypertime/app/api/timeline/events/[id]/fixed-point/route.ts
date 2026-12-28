import { readBody, route, uuidOr404 } from "@/lib/api";
import { eventSchema } from "@/lib/schemas";
import { addFixedPoint, fixEvent } from "@/lib/timeline/events";
import { requireMod } from "@/lib/viewer";

/** Makes an event a Fixed Point. With "new" in place of an id, writes one from what is sent. */
export const POST = route<RouteContext<"/api/timeline/events/[id]/fixed-point">>(async (req, { params }) => {
  const viewer = await requireMod();
  const { id } = await params;
  return id === "new" ? addFixedPoint(viewer, await readBody(req, eventSchema)) : fixEvent(viewer, uuidOr404(id));
});
