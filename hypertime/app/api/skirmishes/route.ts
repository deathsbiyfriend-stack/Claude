import { readBody, route } from "@/lib/api";
import { skirmishSchema } from "@/lib/schemas";
import { openSkirmish } from "@/lib/skirmish/fights";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => openSkirmish(await requireMember(), await readBody(req, skirmishSchema)));
