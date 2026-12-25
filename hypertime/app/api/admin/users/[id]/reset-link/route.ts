import { handmadeResetPath, RESET_HOURS } from "@/lib/account";
import { ApiError, route, uuidOr404 } from "@/lib/api";
import { db } from "@/lib/db";
import { audit } from "@/lib/moderation";
import { notify } from "@/lib/notify";
import { requireAdmin } from "@/lib/viewer";

/** Makes a one-time link for an admin to pass on. Logged, and shown to the player, because it lets whoever holds it into the account. */
export const POST = route<RouteContext<"/api/admin/users/[id]/reset-link">>(async (_req, { params }) => {
  const viewer = await requireAdmin();
  const id = uuidOr404((await params).id);
  const target = await db.user.findUnique({ where: { id }, select: { role: true } });
  if (!target) throw new ApiError(404, "That player no longer exists.");
  if (id === viewer.id) throw new ApiError(409, "Change your own password in Settings.");
  if (target.role === "ADMIN") throw new ApiError(403, "You cannot reset another admin's password. Change their role first.");
  const path = await handmadeResetPath(id);
  await audit(viewer.id, { targetType: "USER", targetId: id, action: "RESET_LINK" });
  await notify(id, { type: "MODERATION", title: `${viewer.username} made a password reset link for your account`, body: "If you did not ask for one, tell another admin.", href: "/settings#account" });
  return { path, hours: RESET_HOURS.admin };
});
