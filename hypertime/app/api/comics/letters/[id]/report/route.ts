import { readBody, route, uuidOr404 } from "@/lib/api";
import { keepLetter, reportLetter } from "@/lib/comics/letters-page";
import { reportSchema } from "@/lib/comics/schemas";
import { requireMember, requireMod } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (req, ctx) => reportLetter(await requireMember(), await at(ctx), (await readBody(req, reportSchema)).note));
/** A moderator looked, and it can stay. */
export const DELETE = route<At>(async (_req, ctx) => keepLetter(await requireMod(), await at(ctx)));
