import { readBody, route, uuidOr404 } from "@/lib/api";
import { decideImmunity } from "@/lib/immunity";
import { immunityDecisionSchema } from "@/lib/schemas";
import { requireMember } from "@/lib/viewer";

/** A yes or no from staff, or the end of one: revoked by staff, or given up by its player. */
export const POST = route<RouteContext<"/api/immunity/[id]">>(async (req, { params }) => decideImmunity(await requireMember(), uuidOr404((await params).id), await readBody(req, immunityDecisionSchema)));
