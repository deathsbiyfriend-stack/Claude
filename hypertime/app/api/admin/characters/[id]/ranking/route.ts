import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { setRanked } from "@/lib/characters";
import { requireAdmin } from "@/lib/viewer";

const input = z.object({ ranked: z.boolean() });

export const PUT = route<RouteContext<"/api/admin/characters/[id]/ranking">>(async (req, { params }) => {
  const viewer = await requireAdmin();
  return setRanked(viewer, uuidOr404((await params).id), (await readBody(req, input)).ranked);
});
