import { readBody, route, uuidOr404 } from "@/lib/api";
import { changeSkirmish, endSkirmish } from "@/lib/skirmish/fights";
import { settingsSchema } from "@/lib/skirmish/schemas";
import { requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/skirmishes/[id]">;

export const PATCH = route<Ctx>(async (req, { params }) => changeSkirmish(await requireMember(), uuidOr404((await params).id), await readBody(req, settingsSchema)));
/** Calls it off. It stays in the thread, without a winner. */
export const DELETE = route<Ctx>(async (_, { params }) => endSkirmish(await requireMember(), uuidOr404((await params).id)));
