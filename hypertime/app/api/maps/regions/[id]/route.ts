import { ApiError, readBody, route, uuidOr404 } from "@/lib/api";
import { deletePlace, editPlace } from "@/lib/atlas/places";
import { placePatchSchema } from "@/lib/atlas/schemas";
import { placeDetail } from "@/lib/atlas/view";
import { getViewer, requireMod } from "@/lib/viewer";

type Ctx = RouteContext<"/api/maps/regions/[id]">;
export const GET = route<Ctx>(async (_, { params }) => {
  const place = await placeDetail(uuidOr404((await params).id), await getViewer());
  if (!place) throw new ApiError(404, "That place is not on the map any more.");
  return place;
});
export const PATCH = route<Ctx>(async (req, { params }) => editPlace(await requireMod(), uuidOr404((await params).id), await readBody(req, placePatchSchema)));
export const DELETE = route<Ctx>(async (_, { params }) => deletePlace(await requireMod(), uuidOr404((await params).id)));
