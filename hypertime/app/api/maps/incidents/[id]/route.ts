import { route, uuidOr404 } from "@/lib/api";
import { endIncident } from "@/lib/atlas/places";
import { requireMod } from "@/lib/viewer";

export const DELETE = route<RouteContext<"/api/maps/incidents/[id]">>(async (_, { params }) => endIncident(await requireMod(), uuidOr404((await params).id)));
