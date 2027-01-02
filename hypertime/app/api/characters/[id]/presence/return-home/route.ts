import { route, uuidOr404 } from "@/lib/api";
import { returnHome } from "@/lib/atlas/presence";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/characters/[id]/presence/return-home">>(async (_, { params }) => returnHome(await requireMember(), uuidOr404((await params).id)));
