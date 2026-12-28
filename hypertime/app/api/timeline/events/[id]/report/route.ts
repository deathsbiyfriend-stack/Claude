import { readBody, route, uuidOr404 } from "@/lib/api";
import { reportSchema } from "@/lib/schemas";
import { reportEvent } from "@/lib/timeline/events";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/timeline/events/[id]/report">>(async (req, { params }) => reportEvent(await requireMember(), uuidOr404((await params).id), (await readBody(req, reportSchema)).reason));
