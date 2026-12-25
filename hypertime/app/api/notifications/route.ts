import { route } from "@/lib/api";
import { db } from "@/lib/db";
import { requireViewer } from "@/lib/viewer";

export const GET = route(async () => {
  const viewer = await requireViewer();
  const [notifications, unread] = await Promise.all([
    db.notification.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.notification.count({ where: { userId: viewer.id, readAt: null } }),
  ]);
  return { notifications, unread, coins: viewer.coins };
});

/** Marks everything read. */
export const POST = route(async () => {
  const viewer = await requireViewer();
  await db.notification.updateMany({ where: { userId: viewer.id, readAt: null }, data: { readAt: new Date() } });
});
