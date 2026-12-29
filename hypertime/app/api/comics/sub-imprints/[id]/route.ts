import { readBody, route, uuidOr404 } from "@/lib/api";
import { deleteImprint, updateImprint } from "@/lib/comics/orders";
import { imprintSchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const PATCH = route<At>(async (req, ctx) => updateImprint(await requireMember(), await at(ctx), await readBody(req, imprintSchema)));
export const DELETE = route<At>(async (_req, ctx) => deleteImprint(await requireMember(), await at(ctx)));
