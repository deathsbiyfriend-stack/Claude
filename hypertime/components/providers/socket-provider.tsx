"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import type { ClientEvents, ServerEvents } from "@/lib/realtime";
import { useViewer } from "../viewer-context";

type Client = Socket<ServerEvents, ClientEvents>;
const SocketContext = createContext<{ socket: Client | null; online: number | null; ready: boolean }>({ socket: null, online: null, ready: false });

export function SocketProvider({ children }: { children: ReactNode }) {
  const viewer = useViewer();
  const router = useRouter();
  const [socket, setSocket] = useState<Client | null>(null);
  const [online, setOnline] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  // One connection per signed-in user. Signing in or out reconnects with the new cookie.
  useEffect(() => {
    const client: Client = io({ path: "/api/socket", transports: ["websocket", "polling"] });
    client.on("presence", (p) => setOnline(p.online));
    client.on("ready", () => setReady(true));
    client.on("disconnect", () => setReady(false));
    client.on("moderation:result", (r) => {
      const approved = r.status === "APPROVED";
      const show = approved ? toast.success : toast.error;
      show(approved ? `Approved: ${r.title}` : `Needs changes: ${r.title}`, {
        description: r.comment ?? undefined,
        duration: approved ? 7000 : 15_000,
        action: { label: "Open", onClick: () => router.push(r.href) },
      });
      router.refresh();
    });
    client.on("notification", (n) =>
      toast(n.title, {
        description: n.body ?? undefined,
        action: n.href ? { label: "Open", onClick: () => router.push(n.href!) } : undefined,
      }),
    );
    client.on("coins:changed", () => router.refresh());
    // A ban or a new password. Reconnect and reload, and the server decides whether we are still signed in.
    client.on("session:changed", () => {
      client.disconnect().connect();
      router.refresh();
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the socket is an external system, created here
    setSocket(client);
    return () => {
      client.removeAllListeners();
      client.disconnect();
      setSocket(null);
      setReady(false);
    };
  }, [viewer?.id, router]);

  return <SocketContext.Provider value={{ socket, online, ready }}>{children}</SocketContext.Provider>;
}

export const useOnline = () => useContext(SocketContext).online;

/** Listens for one event for as long as the component is mounted. */
export function useSocketEvent<E extends keyof ServerEvents>(event: E, handler: ServerEvents[E]) {
  const { socket } = useContext(SocketContext);
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!socket) return;
    const listener = ((...args: unknown[]) => (latest.current as (...a: unknown[]) => void)(...args)) as ServerEvents[E];
    socket.on(event, listener as never);
    return () => void socket.off(event, listener as never);
  }, [socket, event]);
}

/** Whether the live connection is up right now. Everything it brings can also be asked for, only less often. */
export const useConnected = () => useContext(SocketContext).ready;

/** Tells the server that somebody is looking at their phone, so that it does not ring the bell on the forum as well. */
export function usePhoneOpen() {
  const { socket } = useContext(SocketContext);
  useEffect(() => {
    if (!socket) return;
    const tell = () => void (socket.connected && socket.emit(document.visibilityState === "visible" ? "phone:open" : "phone:close"));
    tell();
    socket.on("connect", tell);
    document.addEventListener("visibilitychange", tell);
    return () => {
      socket.off("connect", tell);
      document.removeEventListener("visibilitychange", tell);
      socket.emit("phone:close");
    };
  }, [socket]);
}

/** Hears about every change on the maps for as long as one of them is open. */
export function useAtlasOpen() {
  const { socket } = useContext(SocketContext);
  useEffect(() => {
    if (!socket) return;
    const tell = () => void socket.emit("atlas:open");
    if (socket.connected) tell();
    socket.on("connect", tell);
    return () => {
      socket.off("connect", tell);
      socket.emit("atlas:close");
    };
  }, [socket]);
}

/** Joins a thread's room and refreshes the page when anything in it changes. */
export function useLiveThread(threadId: string) {
  const { socket } = useContext(SocketContext);
  const router = useRouter();
  useEffect(() => {
    if (!socket) return;
    const join = () => socket.emit("thread:join", threadId);
    if (socket.connected) join();
    socket.on("connect", join);
    return () => {
      socket.off("connect", join);
      socket.emit("thread:leave", threadId);
    };
  }, [socket, threadId]);
  useSocketEvent("thread:changed", (t) => t.threadId === threadId && router.refresh());
}
