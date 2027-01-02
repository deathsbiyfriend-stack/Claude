import { ApiError, route } from "@/lib/api";
import { mapOr404 } from "@/lib/atlas/asked";
import { pastOn } from "@/lib/atlas/past";

export const GET = route<RouteContext<"/api/maps/[world]/era/[year]">>(async (_, { params }) => {
  const { world, year } = await params;
  if (!/^\d{1,4}$/.test(year)) throw new ApiError(404, "There is no such year.");
  return pastOn(await mapOr404(world), Number(year));
});
