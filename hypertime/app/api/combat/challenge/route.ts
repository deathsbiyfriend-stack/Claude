import { readBody, route } from "@/lib/api";
import { challenge } from "@/lib/combat";
import { challengeSchema } from "@/lib/schemas";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => challenge(await requireMember(), await readBody(req, challengeSchema)));
