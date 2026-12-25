import { readBody, route } from "@/lib/api";
import { respond } from "@/lib/combat";
import { respondSchema } from "@/lib/schemas";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => respond(await requireMember(), await readBody(req, respondSchema)));
