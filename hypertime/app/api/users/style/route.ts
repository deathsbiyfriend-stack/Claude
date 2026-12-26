import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { styleSchema } from "@/lib/profile-style";
import { requireMember } from "@/lib/viewer";

/** Saves the whole look of a profile at once, including which scene is playing on it. */
export const PUT = route(async (req) => {
  const viewer = await requireMember();
  const { scene, ...style } = await readBody(req, styleSchema);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: viewer.id }, data: { style } });
    await tx.inventory.updateMany({ where: { userId: viewer.id, item: { cosmeticType: "SCENE" } }, data: { equipped: false } });
    if (!scene) return;
    const { count } = await tx.inventory.updateMany({ where: { userId: viewer.id, itemId: scene, item: { cosmeticType: "SCENE" } }, data: { equipped: true } });
    if (count === 0) throw new ApiError(404, "You do not own that scene yet.");
  });
});
