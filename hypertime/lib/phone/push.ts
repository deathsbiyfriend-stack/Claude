import { db } from "../db";
import { getIO, rooms } from "../realtime";
import type { PhoneEvent } from "./view";

type Without<T> = T extends unknown ? Omit<T, "for"> : never;

/** Who is holding each of these phones: the player, or for a news desk every admin. */
async function holders(accountIds: string[]) {
  const rows = await db.phoneAccount.findMany({ where: { id: { in: accountIds } }, select: { id: true, character: { select: { userId: true } } } });
  const admins = rows.some((r) => !r.character) ? (await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true } })).map((u) => u.id) : [];
  const byUser = new Map<string, string[]>();
  for (const r of rows) for (const userId of r.character ? [r.character.userId] : admins) byUser.set(userId, [...(byUser.get(userId) ?? []), r.id]);
  return byUser;
}

/** Tells these phones, and nobody else, that something happened. Who they are is asked again every time, so whoever has left hears nothing more. */
export async function push(accountIds: string[], event: Without<PhoneEvent>) {
  const io = getIO();
  if (!io || accountIds.length === 0) return;
  for (const [userId, mine] of await holders(accountIds)) io.to(rooms.user(userId)).emit("phone", { ...event, for: mine } as PhoneEvent);
}

export const announcePost = (post: { id: string; authorId: string }) => void getIO()?.to(rooms.phones).emit("pulse:new", { postId: post.id, authorId: post.authorId });
/** Whether somebody has their phone open somewhere right now. */
export const looking = (userId: string) => (getIO()?.sockets.adapter.rooms.get(rooms.phoneOf(userId))?.size ?? 0) > 0;
