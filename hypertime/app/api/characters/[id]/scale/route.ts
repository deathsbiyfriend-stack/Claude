import { readBody, route, uuidOr404 } from "@/lib/api";
import { decideScaleSchema, myScaleSchema, setScaleSchema } from "@/lib/scale/schemas";
import { askScale, decideScale, setRestraint, setScale, withdrawScale } from "@/lib/scale/setting";
import { requireMember, requireMod } from "@/lib/viewer";

type Ctx = RouteContext<"/api/characters/[id]/scale">;

/** Whoever plays them: asks for another scale, takes that back, or says how they treat somebody smaller. */
export const POST = route<Ctx>(async (req, { params }) => {
  const [viewer, id, body] = [await requireMember(), uuidOr404((await params).id), await readBody(req, myScaleSchema)];
  return body.action === "ask" ? askScale(viewer, id, body) : body.action === "withdraw" ? withdrawScale(viewer, id) : setRestraint(viewer, id, body.restraint);
});
/** The staff sets it. */
export const PUT = route<Ctx>(async (req, { params }) => setScale(await requireMod(), uuidOr404((await params).id), await readBody(req, setScaleSchema)));
/** The staff answers a request. */
export const PATCH = route<Ctx>(async (req, { params }) => decideScale(await requireMod(), uuidOr404((await params).id), await readBody(req, decideScaleSchema)));
