import { route, uuidOr404 } from "@/lib/api";
import { endBossFight } from "@/lib/nemesis/fights";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/nemesis/fights/[id]/end">;

export const POST = route<Ctx>(async (_, { params }) => endBossFight(await requireMember(), uuidOr404((await params).id)));
