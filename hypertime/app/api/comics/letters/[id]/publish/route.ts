import { readBody, route, uuidOr404 } from "@/lib/api";
import { publishLetter } from "@/lib/comics/letters-page";
import { replySchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

export const POST = route<At>(async (req, ctx) => publishLetter(await requireMember(), await at(ctx), (await readBody(req, replySchema.partial())).response));
