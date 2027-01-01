import { route, uuidOr404 } from "@/lib/api";
import { unlockThread } from "@/lib/threads/closing";
import { requireMember } from "@/lib/viewer";

export const POST = route<RouteContext<"/api/threads/[id]/unlock">>(async (_req, { params }) => unlockThread(await requireMember(), uuidOr404((await params).id)));
