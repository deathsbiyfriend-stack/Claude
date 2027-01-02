import { readBody, route } from "@/lib/api";
import { addIncident } from "@/lib/atlas/places";
import { incidentSchema } from "@/lib/atlas/schemas";
import { requireMod } from "@/lib/viewer";

export const POST = route(async (req) => addIncident(await requireMod(), await readBody(req, incidentSchema)));
