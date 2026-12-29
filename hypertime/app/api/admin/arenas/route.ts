import { readBody, route } from "@/lib/api";
import { addArena } from "@/lib/nemesis/arenas";
import { arenaSchema } from "@/lib/nemesis/schemas";
import { requireMod } from "@/lib/viewer";

export const POST = route(async (req) => {
  await requireMod();
  return addArena(await readBody(req, arenaSchema));
});
