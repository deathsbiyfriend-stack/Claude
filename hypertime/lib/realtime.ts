import type { Server } from "socket.io";

/** Events the server sends. The client half is components/providers/socket-provider.tsx. */
export type ServerEvents = {
  notification: (n: { id: string; type: string; title: string; body: string | null; href: string | null }) => void;
  "moderation:result": (r: { targetType: string; targetId: string; status: string; title: string; comment: string | null; href: string }) => void;
  "queue:changed": () => void;
  "thread:changed": (t: { threadId: string }) => void;
  "coins:changed": () => void;
  presence: (p: { online: number }) => void;
  "session:changed": () => void;
};
export type ClientEvents = { "thread:join": (id: string) => void; "thread:leave": (id: string) => void };

type IO = Server<ClientEvents, ServerEvents>;
const holder = globalThis as unknown as { io?: IO };

export const setIO = (io: IO) => void (holder.io = io);

/** Undefined when the app runs without server.ts, for example under `next start` or in scripts. */
export const getIO = () => holder.io;

export const rooms = { user: (id: string) => `user:${id}`, thread: (id: string) => `thread:${id}`, mods: "mods" };

/**
 * Stops private events reaching this account's open tabs and has them reload. Each tab then finds out
 * for itself whether its session still counts.
 */
export function endSessions(userId: string) {
  const io = getIO();
  io?.to(rooms.user(userId)).emit("session:changed");
  io?.in(rooms.user(userId)).socketsLeave([rooms.mods, rooms.user(userId)]);
}
