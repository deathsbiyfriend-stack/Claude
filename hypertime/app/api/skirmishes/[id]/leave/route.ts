import { readBody, route, uuidOr404 } from "@/lib/api";
import { leaveSkirmish } from "@/lib/skirmish/fights";
import { leaveSchema } from "@/lib/skirmish/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]/leave">;

export const POST = route<Ctx>(async (req, { params }) => leaveSkirmish(await requireMember(), uuidOr404((await params).id), (await readBody(req, leaveSchema)).seatId));
