import { readBody, route, uuidOr404 } from "@/lib/api";
import { deleteCover, updateCover } from "@/lib/comics/covers";
import { coverInput } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const PATCH = route<At>(async (req, ctx) => updateCover(await requireMember(), await at(ctx), await readBody(req, coverInput)));
export const DELETE = route<At>(async (_req, ctx) => deleteCover(await requireMember(), await at(ctx)));
