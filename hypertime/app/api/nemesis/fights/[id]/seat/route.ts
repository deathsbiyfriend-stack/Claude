import { readBody, route, uuidOr404 } from "@/lib/api";
import { answerSeat, invite } from "@/lib/nemesis/fights";
import { seatSchema } from "@/lib/nemesis/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/nemesis/fights/[id]/seat">;

export const POST = route<Ctx>(async (req, { params }) => {
  const [viewer, id, input] = [await requireMember(), uuidOr404((await params).id), await readBody(req, seatSchema)];
  return input.action === "invite" ? invite(viewer, id, input.characterId) : answerSeat(viewer, id, input);
});
