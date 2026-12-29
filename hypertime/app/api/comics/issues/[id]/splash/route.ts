import { readBody, route, uuidOr404 } from "@/lib/api";
import { removeSplash, saveSplash } from "@/lib/comics/inside";
import { splashSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

const save = route<At>(async (req, ctx) => saveSplash(await requireMember(), await at(ctx), await readBody(req, splashSchema)));
export { save as PATCH, save as POST };
export const DELETE = route<At>(async (_req, ctx) => removeSplash(await requireMember(), await at(ctx)));
