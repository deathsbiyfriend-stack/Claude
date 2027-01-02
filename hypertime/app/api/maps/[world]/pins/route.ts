import { readBody, route } from "@/lib/api";
import { mapOr404 } from "@/lib/atlas/asked";
import { directory } from "@/lib/atlas/directory";
import { addPin, pinsOn } from "@/lib/atlas/pins";
import { pinSchema } from "@/lib/atlas/schemas";
import { getViewer, requireMember } from "@/lib/viewer";

type Ctx = RouteContext<"/api/maps/[world]/pins">;
export const GET = route<Ctx>(async (_, { params }) => {
  const world = await mapOr404((await params).world);
  return { pins: await pinsOn((await directory()).world.get(world)!.id, await getViewer()) };
});
export const POST = route<Ctx>(async (req, { params }) => addPin(await requireMember(), await mapOr404((await params).world), await readBody(req, pinSchema)));
