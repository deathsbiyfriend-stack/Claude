import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { standDown } from "@/lib/nemesis/nemesis";
import { requireMember } from "@/lib/viewer";

export const POST = route(async (req) => standDown(await requireMember(), (await readBody(req, z.object({ characterId: z.uuid().optional() }))).characterId));
