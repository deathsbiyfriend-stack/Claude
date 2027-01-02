import { route } from "@/lib/api";
import { mapOr404 } from "@/lib/atlas/asked";
import { happeningOn } from "@/lib/atlas/happening";

export const GET = route<RouteContext<"/api/maps/[world]/incidents">>(async (_, { params }) => {
  const world = await mapOr404((await params).world);
  return { happening: await happeningOn(world) };
});
