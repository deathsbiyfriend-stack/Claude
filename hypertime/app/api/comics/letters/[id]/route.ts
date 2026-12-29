import { readBody, route, uuidOr404 } from "@/lib/api";
import { answerLetter, removeLetter } from "@/lib/comics/letters-page";
import { replySchema } from "@/lib/comics/schemas";
import { requireMember } from "@/lib/viewer";

type At = { params: Promise<{ id: string }> };
const at = async ({ params }: At) => uuidOr404((await params).id);

/** The answer of whoever owns the comic. */
export const PATCH = route<At>(async (req, ctx) => answerLetter(await requireMember(), await at(ctx), (await readBody(req, replySchema)).response));
/** Its writer takes it back, or a moderator takes it away. */
export const DELETE = route<At>(async (req, ctx) => removeLetter(await requireMember(), await at(ctx), req.nextUrl.searchParams.get("reason")?.slice(0, 500)));
