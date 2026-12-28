import { readBody, route, uuidOr404 } from "@/lib/api";
import { eraPatchSchema } from "@/lib/schemas";
import { editEra } from "@/lib/timeline/events";
import { requireAdmin } from "@/lib/viewer";

/** Eras can be described differently. They cannot be removed, so there is nothing here that would. */
export const PATCH = route<RouteContext<"/api/timeline/eras/[id]">>(async (req, { params }) => editEra(await requireAdmin(), uuidOr404((await params).id), await readBody(req, eraPatchSchema)));
