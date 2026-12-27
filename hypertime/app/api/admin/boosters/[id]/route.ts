import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { correctBoosts } from "@/lib/boosters/admin";
import { requireAdmin } from "@/lib/viewer";

export const PATCH = route<RouteContext<"/api/admin/boosters/[id]">>(async (req, { params }) => {
  const viewer = await requireAdmin();
  const { boosts } = await readBody(req, z.object({ boosts: z.number().int().min(1, "Everybody on this list has at least one.").max(50, "That is more boosts than one person can have.") }));
  await correctBoosts(viewer, uuidOr404((await params).id), boosts);
});
