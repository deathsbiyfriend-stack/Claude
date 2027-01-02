import { route } from "@/lib/api";
import { mapOr404 } from "@/lib/atlas/asked";
import { controlOn } from "@/lib/atlas/people";

export const GET = route<RouteContext<"/api/maps/[world]/territory">>(async (_, { params }) => {
  const world = await mapOr404((await params).world);
  return { control: await controlOn(world) };
});
