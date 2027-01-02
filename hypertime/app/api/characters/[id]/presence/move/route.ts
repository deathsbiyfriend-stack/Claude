import { readBody, route, uuidOr404 } from "@/lib/api";
import { moveTo } from "@/lib/atlas/presence";
import { moveSchema } from "@/lib/atlas/schemas";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/characters/[id]/presence/move">>(async (req, { params }) => moveTo(await requireMember(), uuidOr404((await params).id), await readBody(req, moveSchema)));
