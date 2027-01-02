import { ApiError, route, uuidOr404 } from "@/lib/api";
import { directory } from "@/lib/atlas/directory";
import { recount } from "@/lib/atlas/territory";
import { requireMod } from "@/lib/viewer";

/** Counts again who holds what. It is one count for all the maps, so this place has its answer with the others. */
export const POST = route<RouteContext<"/api/maps/regions/[id]/recompute">>(async (_, { params }) => {
  await requireMod();
  const id = uuidOr404((await params).id);
  await recount();
  const place = (await directory()).place.get(id);
  if (!place) throw new ApiError(404, "That place is not on the map any more.");
  return { controllingFaction: place.controllingFaction, controlLocked: place.controlLocked };
});
