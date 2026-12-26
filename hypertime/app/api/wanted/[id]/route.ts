import { route, uuidOr404 } from "@/lib/api";
import { requireViewer } from "@/lib/viewer";
import { removeWanted } from "@/lib/wanted";

export const DELETE = route<RouteContext<"/api/wanted/[id]">>(async (_req, { params }) => removeWanted(await requireViewer(), uuidOr404((await params).id)));
