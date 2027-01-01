import { readBody, route, uuidOr404 } from "@/lib/api";
import { act } from "@/lib/skirmish/fights";
import { actSchema } from "@/lib/skirmish/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]/act">;

export const POST = route<Ctx>(async (req, { params }) => act(await requireMember(), uuidOr404((await params).id), await readBody(req, actSchema)));
