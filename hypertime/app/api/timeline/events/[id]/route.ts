import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { eventPatchSchema } from "@/lib/schemas";
import { deleteEvent, editEvent } from "@/lib/timeline/events";
import { getEvent } from "@/lib/timeline/read";
import { getViewer, requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/timeline/events/[id]">;

export const GET = route<Ctx>(async (_, { params }) => {
  const event = await getEvent(await getViewer(), uuidOr404((await params).id));
  if (!event) throw new ApiError(404, "That event is not on the Time Stream any more.");
  return event;
});
export const PATCH = route<Ctx>(async (req, { params }) => editEvent(await requireMember(), uuidOr404((await params).id), await readBody(req, eventPatchSchema)));
export const DELETE = route<Ctx>(async (_, { params }) => deleteEvent(await requireMember(), uuidOr404((await params).id)));
