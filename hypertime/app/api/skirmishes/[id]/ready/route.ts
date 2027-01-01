import { readBody, route, uuidOr404 } from "@/lib/api";
import { askReady, setReady } from "@/lib/skirmish/fights";
import { readySchema } from "@/lib/skirmish/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]/ready">;

export const POST = route<Ctx>(async (req, { params }) => {
  const [viewer, id, input] = [await requireMember(), uuidOr404((await params).id), await readBody(req, readySchema)];
  return input.action === "ready" ? setReady(viewer, id, input.on) : askReady(viewer, id);
});
