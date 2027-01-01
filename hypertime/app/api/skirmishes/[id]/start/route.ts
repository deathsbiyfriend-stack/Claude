import { route, uuidOr404 } from "@/lib/api";
import { beginSkirmish } from "@/lib/skirmish/fights";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]/start">;

export const POST = route<Ctx>(async (_, { params }) => beginSkirmish(await requireMember(), uuidOr404((await params).id)));
