import { readBody, route, uuidOr404 } from "@/lib/api";
import { removeAd, updateAd } from "@/lib/comics/inside";
import { adSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const PATCH = route<At>(async (req, ctx) => updateAd(await requireMember(), await at(ctx), await readBody(req, adSchema)));
export const DELETE = route<At>(async (_req, ctx) => removeAd(await requireMember(), await at(ctx)));
