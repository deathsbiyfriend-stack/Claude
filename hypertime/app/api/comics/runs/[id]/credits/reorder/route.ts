import { readBody, route, uuidOr404 } from "@/lib/api";
import { orderCredits } from "@/lib/comics/inside";
import { orderSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const PATCH = route<At>(async (req, ctx) => orderCredits(await requireMember(), await at(ctx), (await readBody(req, orderSchema)).ids));
