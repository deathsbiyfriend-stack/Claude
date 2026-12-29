import { readBody, route, uuidOr404 } from "@/lib/api";
import { removePinUp, updatePinUp } from "@/lib/comics/inside";
import { pinUpSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const PATCH = route<At>(async (req, ctx) => updatePinUp(await requireMember(), await at(ctx), await readBody(req, pinUpSchema)));
export const DELETE = route<At>(async (_req, ctx) => removePinUp(await requireMember(), await at(ctx)));
