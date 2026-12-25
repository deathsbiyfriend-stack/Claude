import { route } from "@/lib/api";
import { db } from "@/lib/db";

export const GET = route(async () => ({ items: await db.shopItem.findMany({ where: { available: true }, orderBy: [{ type: "asc" }, { cost: "asc" }] }) }));
