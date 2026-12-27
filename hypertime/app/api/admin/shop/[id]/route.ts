import { z } from "zod";
import { readBody, route, uuidOr404 } from "@/lib/api";
import { EARLY_DAYS } from "@/lib/boosters/perks";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/viewer";

export const PATCH = route<RouteContext<"/api/admin/shop/[id]">>(async (req, { params }) => {
  await requireAdmin();
  const { boostersFirst, ...change } = await readBody(req, z.object({ cost: z.number().int().min(0).max(1_000_000).optional(), available: z.boolean().optional(), boostersFirst: z.boolean().optional() }));
  // Handing it to boosters first also puts it on the shelf.
  const data = { ...change, ...(boostersFirst !== undefined && { earlyUntil: boostersFirst ? new Date(Date.now() + EARLY_DAYS * 24 * 60 * 60_000) : null, ...(boostersFirst && { available: true }) }) };
  await db.shopItem.update({ where: { id: uuidOr404((await params).id) }, data });
});
