import { ApiError, route, uuidOr404 } from "@/lib/api";
import { db } from "@/lib/db";
import { audit } from "@/lib/moderation";
import { notify } from "@/lib/notify";
import { requireMod } from "@/lib/viewer";

/** Takes down a banner picture a player uploaded. They still own the banner and can choose another picture. */
export const DELETE = route<RouteContext<"/api/moderation/banner/[userId]">>(async (_req, { params }) => {
  const viewer = await requireMod();
  const userId = uuidOr404((await params).userId);
  const { count } = await db.inventory.updateMany({ where: { userId, art: { not: null } }, data: { art: null, equipped: false } });
  if (count === 0) throw new ApiError(404, "That banner is already down.");
  await audit(viewer.id, { targetType: "USER", targetId: userId, action: "REMOVE_BANNER" });
  await notify(userId, { type: "MODERATION", title: "Your banner picture was taken down", body: "A moderator removed it. You still own the banner, so you can upload a different picture.", href: "/shop#banners" });
});
