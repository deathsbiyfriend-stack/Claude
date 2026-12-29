import { ApiError, readBody, route } from "@/lib/api";
import { arenaBy, changeArena } from "@/lib/nemesis/arenas";
import { arenaSchema } from "@/lib/nemesis/schemas";
import { requireMod } from "@/lib/viewer";

export const PATCH = route<RouteContext<"/api/admin/arenas/[key]">>(async (req, { params }) => {
  await requireMod();
  const { key } = await params;
  if (!(await arenaBy(key))) throw new ApiError(404, "There is no such arena.");
  return changeArena(key, await readBody(req, arenaSchema));
});
