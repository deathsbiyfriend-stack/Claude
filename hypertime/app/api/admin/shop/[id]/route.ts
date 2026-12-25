import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/viewer";

export const PATCH = route<RouteContext<"/api/admin/shop/[id]">>(async (req, { params }) => {
  await requireAdmin();
  const data = await readBody(req, z.object({ cost: z.number().int().min(0).max(1_000_000).optional(), available: z.boolean().optional() }));
  await db.shopItem.update({ where: { id: uuidOr404((await params).id) }, data });
});
