import { readBody, route, uuidOr404 } from "@/lib/api";
import { deletePin, editPin } from "@/lib/atlas/pins";
import { pinPatchSchema } from "@/lib/atlas/schemas";
import { requireMember, requireViewer } from "@/lib/viewer";

type Ctx = RouteContext<"/api/maps/pins/[id]">;
export const PATCH = route<Ctx>(async (req, { params }) => editPin(await requireMember(), uuidOr404((await params).id), await readBody(req, pinPatchSchema)));
export const DELETE = route<Ctx>(async (_, { params }) => deletePin(await requireViewer(), uuidOr404((await params).id)));
