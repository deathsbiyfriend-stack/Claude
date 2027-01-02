import { readBody, route } from "@/lib/api";
import { mapOr404 } from "@/lib/atlas/asked";
import { directory } from "@/lib/atlas/directory";
import { addPlace } from "@/lib/atlas/places";
import { placeSchema } from "@/lib/atlas/schemas";
import { worldView } from "@/lib/atlas/view";
import { getViewer, requireMod } from "@/lib/viewer";

type Ctx = RouteContext<"/api/maps/[world]/regions">;
export const GET = route<Ctx>(async (_, { params }) => ({ places: worldView(await directory(), await mapOr404((await params).world), await getViewer())!.places }));
export const POST = route<Ctx>(async (req, { params }) => addPlace(await requireMod(), await mapOr404((await params).world), await readBody(req, placeSchema)));
