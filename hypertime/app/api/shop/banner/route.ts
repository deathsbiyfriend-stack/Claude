import { ApiError, readBody, route } from "@/lib/api";
import { db, type Tx } from "@/lib/db";
import { customBannerSchema, equipSchema } from "@/lib/schemas";
import { requireMember, requireViewer } from "@/lib/viewer";

const takeDown = (tx: Tx, userId: string) => tx.inventory.updateMany({ where: { userId, item: { cosmeticType: "BANNER" } }, data: { equipped: false } });

/** Banners belong to the player's profile, not to a character. One at a time. */
export const POST = route(async (req) => {
  const viewer = await requireViewer();
  const { itemId, equipped } = await readBody(req, equipSchema);
  await db.$transaction(async (tx) => {
    const held = await tx.inventory.findFirst({ where: { userId: viewer.id, itemId, item: { cosmeticType: "BANNER" } }, include: { item: true } });
    if (!held) throw new ApiError(404, "You do not own that banner.");
    if (equipped && held.art === null && (held.item.design as { custom?: boolean }).custom) throw new ApiError(422, "Upload a picture for your banner first.");
    await takeDown(tx, viewer.id);
    if (equipped) await tx.inventory.update({ where: { id: held.id }, data: { equipped: true } });
  });
});

/** Sets the picture on the player's own banner, and flies it. */
export const PUT = route(async (req) => {
  const viewer = await requireMember();
  const { art } = await readBody(req, customBannerSchema);
  await db.$transaction(async (tx) => {
    const held = await tx.inventory.findFirst({ where: { userId: viewer.id, item: { sku: "custom-banner" } } });
    if (!held) throw new ApiError(404, "Buy your own banner in the shop first.");
    await takeDown(tx, viewer.id);
    await tx.inventory.update({ where: { id: held.id }, data: { art, equipped: true } });
  });
});
