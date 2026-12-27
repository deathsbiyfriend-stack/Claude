import { z } from "zod";
import { readBody, route } from "@/lib/api";
import { setSwitches } from "@/lib/boosters/admin";
import { requireAdmin } from "@/lib/viewer";

export const PATCH = route(async (req) => {
  await requireAdmin();
  await setSwitches(await readBody(req, z.object({ higherTiers: z.boolean().optional(), anyCoins: z.boolean().optional() })));
});
