import { ApiError, route } from "@/lib/api";
import { atlasView } from "@/lib/atlas/view";
import { getViewer } from "@/lib/viewer";

export const GET = route<RouteContext<"/api/maps/[world]">>(async (_, { params }) => {
  const view = await atlasView((await params).world, await getViewer());
  if (!view) throw new ApiError(404, "There is no such map.");
  return view;
});
