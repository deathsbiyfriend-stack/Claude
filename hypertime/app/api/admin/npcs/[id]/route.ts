import { route, uuidOr404 } from "@/lib/api";
import { eraseNpc } from "@/lib/npcs/office";
import { requireAdmin } from "@/lib/viewer";

/** For good. Only possible once nobody can bring them back any more. */
export const DELETE = route<RouteContext<"/api/admin/npcs/[id]">>(async (_req, { params }) => eraseNpc(await requireAdmin(), uuidOr404((await params).id)));
