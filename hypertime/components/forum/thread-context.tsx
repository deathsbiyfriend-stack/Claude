"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLiveThread } from "../providers/socket-provider";

type ReplyTarget = { id: string; name: string };
type ThreadState = { replyTo: ReplyTarget | null; reply: (target: ReplyTarget) => void; clearReply: () => void; canReply: boolean };
const ThreadContext = createContext<ThreadState | null>(null);
export function useThread(): ThreadState {
  const value = useContext(ThreadContext);
  if (!value) throw new Error("useThread needs ThreadProvider above it.");
  return value;
}

/** Shared by the posts and the reply box, and keeps the page up to date while it is open. */
export function ThreadProvider({ threadId, canReply, children }: { threadId: string; canReply: boolean; children: ReactNode }) {
  useLiveThread(threadId);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const reply = useCallback((target: ReplyTarget) => {
    setReplyTo(target);
    const box = document.getElementById("reply");
    box?.scrollIntoView({ behavior: "smooth", block: "start" });
    box?.querySelector("textarea")?.focus({ preventScroll: true });
  }, []);
  const clearReply = useCallback(() => setReplyTo(null), []);
  const value = useMemo(() => ({ replyTo, reply, clearReply, canReply }), [replyTo, reply, clearReply, canReply]);
  return <ThreadContext.Provider value={value}>{children}</ThreadContext.Provider>;
}
