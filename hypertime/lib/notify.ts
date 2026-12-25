import { db } from "./db";
import { getIO, rooms } from "./realtime";

type NotificationInput = { type: "MODERATION" | "REPLY" | "COMBAT" | "COINS" | "THREAD" | "QUEUE"; title: string; body?: string | null; href?: string | null };

/** Saves a notification and pushes it to any open tab. Saved first, so nobody misses one by being offline. */
export async function notify(userId: string, input: NotificationInput) {
  const n = await db.notification.create({ data: { userId, type: input.type, title: input.title, body: input.body ?? null, href: input.href ?? null } });
  getIO()?.to(rooms.user(userId)).emit("notification", { id: n.id, type: n.type, title: n.title, body: n.body, href: n.href });
}

export async function notifyMods(input: NotificationInput) {
  const mods = await db.user.findMany({ where: { role: { in: ["MODERATOR", "ADMIN"] } }, select: { id: true } });
  await Promise.all(mods.map((m) => notify(m.id, input)));
}

export const queueChanged = () => getIO()?.to(rooms.mods).emit("queue:changed");
export const threadChanged = (threadId: string) => getIO()?.to(rooms.thread(threadId)).emit("thread:changed", { threadId });
