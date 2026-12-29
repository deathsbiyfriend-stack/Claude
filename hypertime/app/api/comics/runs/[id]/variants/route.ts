import { readBody, route, uuidOr404 } from "@/lib/api";
import { addVariant } from "@/lib/comics/covers";
import { variantSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (req, ctx) => addVariant(await requireMember(), await at(ctx), await readBody(req, variantSchema)));
