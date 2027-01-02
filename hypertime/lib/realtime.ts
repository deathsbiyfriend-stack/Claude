import type { Server } from "socket.io";
import type { AtlasNews } from "./atlas/stir";
import type { PhoneEvent } from "./phone/view";

/** Events the server sends. The client half is components/providers/socket-provider.tsx. */
export type ServerEvents = {
  notification: (n: { id: string; type: string; title: string; body: string | null; href: string | null }) => void;
  "moderation:result": (r: { targetType: string; targetId: string; status: string; title: string; comment: string | null; href: string }) => void;
  "queue:changed": () => void;
  "thread:changed": (t: { threadId: string }) => void;
  "coins:changed": () => void;
  presence: (p: { online: number }) => void;
  /** The connection knows who it belongs to, so nothing meant for them is missed from here on. */
  ready: () => void;
  "session:changed": () => void;
  phone: (e: PhoneEvent) => void;
  /** Somebody posted on Pulse, for everybody to see. */
  "pulse:new": (p: { postId: string; authorId: string }) => void;
  /** Something on the maps is not what it was. */
  atlas: (a: { what: AtlasNews }) => void;
};
export type ClientEvents = { "thread:join": (id: string) => void; "thread:leave": (id: string) => void; "phone:open": () => void; "phone:close": () => void; "atlas:open": () => void; "atlas:close": () => void };

type IO = Server<ClientEvents, ServerEvents>;
const holder = globalThis as unknown as { io?: IO };

export const setIO = (io: IO) => void (holder.io = io);

/** Undefined when the app runs without server.ts, for example under `next start` or in scripts. */
export const getIO = () => holder.io;

export const rooms = { user: (id: string) => `user:${id}`, thread: (id: string) => `thread:${id}`, mods: "mods", /** Everybody with a map open, guests included. */ atlas: "atlas", /** Everybody with their phone open. */ phones: "phones", /** The open phones of one person. */ phoneOf: (id: string) => `phone:${id}` };

/**
 * Stops private events reaching this account's open tabs and has them reload. Each tab then finds out
 * for itself whether its session still counts.
 */
export function endSessions(userId: string) {
  const io = getIO();
  io?.to(rooms.user(userId)).emit("session:changed");
  io?.in(rooms.user(userId)).socketsLeave([rooms.mods, rooms.phones, rooms.phoneOf(userId), rooms.user(userId)]);
}
