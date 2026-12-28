import { readBody, route, uuidOr404 } from "@/lib/api";
import { closeReport, closeSchema } from "@/lib/phone/reports";
import { requireMod } from "@/lib/viewer";

/** What a moderator does about a report from the phone. */
export const POST = route<RouteContext<"/api/moderation/phone/[id]">>(async (req, { params }) => closeReport(await requireMod(), uuidOr404((await params).id), await readBody(req, closeSchema)));
