import { readBody, route, uuidOr404 } from "@/lib/api";
import { addAd } from "@/lib/comics/inside";
import { adSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (req, ctx) => addAd(await requireMember(), await at(ctx), await readBody(req, adSchema)));
