import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { onSaleTo } from "@/lib/economy";
import { getViewer } from "@/lib/viewer";

export const GET = route(async () => ({ items: await db.shopItem.findMany({ where: { available: true, ...onSaleTo(await getViewer()) }, orderBy: [{ type: "asc" }, { cost: "asc" }] }) }));
