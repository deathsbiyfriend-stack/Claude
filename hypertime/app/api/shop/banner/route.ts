import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { equipSchema } from "@/lib/schemas";
import { requireViewer } from "@/lib/viewer";

/** Banners belong to the player's profile, not to a character. One at a time. */
export const POST = route(async (req) => {
  const viewer = await requireViewer();
  const { itemId, equipped } = await readBody(req, equipSchema);
  await db.$transaction(async (tx) => {
    const held = await tx.inventory.findFirst({ where: { userId: viewer.id, itemId, item: { cosmeticType: "BANNER" } } });
    if (!held) throw new ApiError(404, "You do not own that banner.");
    await tx.inventory.updateMany({ where: { userId: viewer.id, item: { cosmeticType: "BANNER" } }, data: { equipped: false } });
    if (equipped) await tx.inventory.update({ where: { id: held.id }, data: { equipped: true } });
  });
});
