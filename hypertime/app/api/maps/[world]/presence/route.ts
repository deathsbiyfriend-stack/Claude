import { route } from "@/lib/api";
import { mapOr404 } from "@/lib/atlas/asked";
import { myPeople } from "@/lib/atlas/presence";
import { controlOn, peopleOn } from "@/lib/atlas/people";
import { getViewer } from "@/lib/viewer";

export const GET = route<RouteContext<"/api/maps/[world]/presence">>(async (_, { params }) => {
  const world = await mapOr404((await params).world);
  const viewer = await getViewer();
  const [people, control, mine] = await Promise.all([peopleOn(world), controlOn(world), viewer ? myPeople(viewer.id) : []]);
  return { people, control, mine };
});
