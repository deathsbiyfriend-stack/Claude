import { route, uuidOr404 } from "@/lib/api";
import { restoreNpc } from "@/lib/npcs/cast";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/npcs/[id]/restore">>(async (_req, { params }) => restoreNpc(await requireMember(), uuidOr404((await params).id)));
