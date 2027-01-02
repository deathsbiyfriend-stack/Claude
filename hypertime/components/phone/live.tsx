"use client";
import { useEffect } from "react";
import { usePhoneOpen, useSocketEvent } from "@/components/providers/socket-provider";
import type { ChatView, Mine as MineType, MessageView, PhoneEvent } from "@/lib/phone/view";
import { cut } from "@/lib/phone/words";
import { noteLine } from "./pulse/screens";
import { usePhone } from "./use-phone";
import type { Store } from "./store";

/** Chats this page is sending something to right now. Their own copy comes back with the answer, not with the live connection. */
export const sending = new Set<string>();
export type Messages = { messages: MessageView[]; more: boolean };
export const chatPath = (id: string) => `messages/threads/${id}`;
/** Puts a message where it belongs: over the copy that is there, or at the end. */
export const put = (store: Store, m: MessageView) =>
  store.set<Messages>(`${chatPath(m.threadId)}/messages`, (d) => ({ ...d, messages: d.messages.some((x) => x.id === m.id) ? d.messages.map((x) => (x.id === m.id ? m : x)) : [...d.messages, m] }));

let audio: AudioContext | undefined;
/** Two short notes, made on the spot. A browser that has not been touched yet stays silent. */
function ping() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") return void audio.resume();
    const at = audio.currentTime;
    for (const [i, hz] of [880, 1318].entries()) {
      const [tone, level] = [audio.createOscillator(), audio.createGain()];
      tone.type = "sine";
      tone.frequency.value = hz;
      level.gain.setValueAtTime(0.0001, at + i * 0.09);
      level.gain.exponentialRampToValueAtTime(0.12, at + i * 0.09 + 0.012);
      level.gain.exponentialRampToValueAtTime(0.0001, at + i * 0.09 + 0.28);
      tone.connect(level).connect(audio.destination);
      tone.start(at + i * 0.09);
      tone.stop(at + i * 0.09 + 0.3);
    }
  } catch {}
}

/** Everything that happens by itself. Draws nothing. */
export function Live() {
  const { me, accounts, store, path, recount, tell, go } = usePhone();
  usePhoneOpen();
  // The first tap lets the browser make a sound later on.
  useEffect(() => {
    const wake = () => {
      try {
        audio ??= new AudioContext();
        void audio.resume();
      } catch {}
    };
    window.addEventListener("pointerdown", wake, { once: true });
    return () => window.removeEventListener("pointerdown", wake);
  }, []);
  const total = accounts.reduce((n, a) => n + a.unread.pulse + a.unread.messages, 0);
  useEffect(() => {
    document.title = total > 0 ? `(${total}) Phone` : "Phone";
  }, [total, path]);

  useSocketEvent("phone", (e: PhoneEvent) => {
    const forMe = e.for.includes(me.id);
    const who = forMe ? me : accounts.find((a) => e.for.includes(a.id));
    if (!who) return;
    /** On another phone of yours, the banner says whose, and a tap picks that one up. */
    const banner = (title: string, text: string, face: MineType | { name: string; avatar: string | null; handle: string; desk: boolean } | undefined, href: string) => tell({ title: forMe ? title : `${title} to ${who.name}`, text, face, href, as: who.id });
    if (e.type === "note") {
      recount();
      if (forMe) {
        store.touch("notifications");
        if ((e.note.type === "COMMENT" || e.note.type === "REPLY") && path === e.note.href) store.stale(`pulse/posts/${path.split("/").pop()}`);
        if (e.note.type.startsWith("POST_")) store.stale("pulse/");
      }
      if (path === "/phone/pulse/notifications" && forMe) return;
      banner(e.note.actor?.name ?? "Pulse", e.note.text ? `${noteLine(e.note)}: ${cut(e.note.text, 80)}` : noteLine(e.note), e.note.actor ?? undefined, e.note.href);
      return;
    }
    const chat = chatPath(e.threadId);
    if (e.type === "dm:typing") return; // the chat itself listens for these
    if (e.type === "dm:read") {
      if (forMe) store.set<{ chat: ChatView }>(chat, (d) => ({ chat: { ...d.chat, members: d.chat.members.map((m) => (m.id === e.accountId ? { ...m, readAt: e.at } : m)) } }));
      if (accounts.some((a) => a.id === e.accountId)) {
        recount();
        store.touch("messages/threads");
      }
      return;
    }
    if (forMe && e.message && !(sending.has(e.threadId) && e.message.senderId === me.id && e.type === "dm:message")) put(store, e.message);
    if (e.type === "dm:react") return;
    if (forMe) {
      store.touch("messages/threads");
      store.touch("home");
    }
    if (e.type === "dm:message") {
      recount();
      const reading = forMe && path === `/phone/messages/${e.threadId}` && document.visibilityState === "visible";
      if (reading || e.quiet || accounts.some((a) => a.id === e.message.senderId)) return;
      if (who.settings.sounds) ping();
      banner(e.from?.name ?? "New message", cut(e.message.text, 90) || "Sent a picture", e.from, `/phone/messages/${e.threadId}`);
      return;
    }
    if (e.type === "dm:edit" || e.type === "dm:delete" || !forMe) return;
    if ("out" in e && e.out) {
      // Whoever left by themselves knows. Whoever was taken out is told once.
      if (path.startsWith(`/phone/messages/${e.threadId}`)) go("/phone/messages", { replace: true });
      if (e.type === "dm:member_removed") tell({ title: "You are out of the group", text: "Its owner took you out of it." });
      store.drop(chat);
      store.drop(`${chat}/messages`);
    } else store.touch(chat);
  });
  return null;
}
