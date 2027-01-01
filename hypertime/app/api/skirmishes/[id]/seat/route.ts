import { readBody, route, uuidOr404 } from "@/lib/api";
import { invite, removeSeat } from "@/lib/skirmish/fights";
import { seatSchema } from "@/lib/skirmish/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]/seat">;

export const POST = route<Ctx>(async (req, { params }) => {
  const [viewer, id, input] = [await requireMember(), uuidOr404((await params).id), await readBody(req, seatSchema)];
  return input.action === "invite" ? invite(viewer, id, input) : removeSeat(viewer, id, input.seatId);
});
