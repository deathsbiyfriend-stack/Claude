import { readBody, route, uuidOr404 } from "@/lib/api";
import { joinSkirmish } from "@/lib/skirmish/fights";
import { joinSchema } from "@/lib/skirmish/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]/join">;

export const POST = route<Ctx>(async (req, { params }) => joinSkirmish(await requireMember(), uuidOr404((await params).id), await readBody(req, joinSchema)));
