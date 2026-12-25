import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { endFight } from "@/lib/combat";
import { requireMod } from "@/lib/viewer";

export const POST = route(async (req) => endFight(await requireMod(), (await readBody(req, z.object({ encounterId: z.uuid() }))).encounterId));
