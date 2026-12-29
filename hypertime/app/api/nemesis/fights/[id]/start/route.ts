import { route, uuidOr404 } from "@/lib/api";
import { startFight } from "@/lib/nemesis/fights";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/nemesis/fights/[id]/start">;

export const POST = route<Ctx>(async (_, { params }) => startFight(await requireMember(), uuidOr404((await params).id)));
