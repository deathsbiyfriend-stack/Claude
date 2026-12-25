import { route, uuidOr404 } from "@/lib/api";
import { liftBan } from "@/lib/bans";
import { requireMod } from "@/lib/viewer";

export const DELETE = route<RouteContext<"/api/moderation/bans/[userId]">>(async (_req, { params }) => liftBan(await requireMod(), uuidOr404((await params).userId)));
