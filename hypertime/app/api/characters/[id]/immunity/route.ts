import { readBody, route, uuidOr404 } from "@/lib/api";
import { askImmunity } from "@/lib/immunity";
import { immunitySchema } from "@/lib/schemas";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/characters/[id]/immunity">>(async (req, { params }) => askImmunity(await requireMember(), uuidOr404((await params).id), await readBody(req, immunitySchema)));
