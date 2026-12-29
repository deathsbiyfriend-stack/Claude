import { readBody, route } from "@/lib/api";
import { openFight } from "@/lib/nemesis/fights";
import { requireMember } from "@/lib/viewer";
import { bossThreadSchema } from "@/lib/schemas";

export const POST = route(async (req) => openFight(await requireMember(), await readBody(req, bossThreadSchema)));
