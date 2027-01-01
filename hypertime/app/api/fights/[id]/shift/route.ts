import { readBody, route, uuidOr404 } from "@/lib/api";
import { shiftFighter } from "@/lib/scale/fights";
import { shiftSchema } from "@/lib/scale/schemas";
import { requireMod } from "@/lib/viewer";

/** The staff changes how big somebody is in one fight, whatever kind of fight it is. */
export const POST = route<RouteContext<"/api/fights/[id]/shift">>(async (req, { params }) => shiftFighter(await requireMod(), uuidOr404((await params).id), await readBody(req, shiftSchema)));
