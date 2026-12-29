import { readBody, route, uuidOr404 } from "@/lib/api";
import { voteOrder } from "@/lib/comics/orders";
import { requireMember } from "@/lib/viewer";
import { z } from "zod";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (req, ctx) => voteOrder(await requireMember(), await at(ctx), (await readBody(req, z.object({ helpful: z.boolean().nullable() }))).helpful));
