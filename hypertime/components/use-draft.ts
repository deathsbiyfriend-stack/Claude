"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api, ClientError } from "@/lib/client";
import { DraftKeeper, type DraftKind, type DraftPlaces } from "@/lib/draft-keeper";
import { useViewer } from "./viewer-context";

/** For a form that does not keep one. */
const NOWHERE: DraftPlaces = { readLocal: () => null, writeLocal: () => {}, load: async () => null, save: async () => ({ savedAt: "" }), passing: () => false };

/** This browser and the account, as two places to keep one draft. */
function placesFor(key: string, userId: string): DraftPlaces {
  // Kept apart for each player, because a family can share a computer. The other name is from before that.
  const [name, before] = [`draft:${userId}:${key}`, `draft:${key}`];
  return {
    readLocal: () => {
      try {
        return localStorage.getItem(name) ?? localStorage.getItem(before);
      } catch {
        return null; // private browsing can refuse storage; the account still has it
      }
    },
    writeLocal: (text) => {
      try {
        if (text) localStorage.setItem(name, text);
        else localStorage.removeItem(name);
        localStorage.removeItem(before);
      } catch {}
    },
    load: async () => (await api<{ draft: Awaited<ReturnType<DraftPlaces["load"]>> }>(`/api/drafts?key=${encodeURIComponent(key)}`)).draft,
    save: (data, base, closing) => {
      const json = { key, data, base };
      return api("/api/drafts", { method: "PUT", json, keepalive: closing && JSON.stringify(json).length < 20_000 });
    },
    passing: (error) => error instanceof ClientError && ![401, 403, 422].includes(error.status),
  };
}

export type { DraftKind };

/** Unfinished writing that survives a reload, a wrong click and a change of device. It is let go of once it is sent. Without a key, nothing is kept. */
export function useDraft<T extends object>(key: string | null, kind: DraftKind<T>) {
  const viewer = useViewer();
  const [keeper] = useState(() => new DraftKeeper(kind, key && viewer ? placesFor(key, viewer.id) : NOWHERE));
  const view = useSyncExternalStore(keeper.subscribe, keeper.read, keeper.read);
  useEffect(() => {
    void keeper.open();
    // Going from the phone to the computer and back brings the newest version each time.
    const look = () => (document.visibilityState === "hidden" ? keeper.close() : keeper.back());
    const back = () => keeper.back();
    const online = () => void keeper.check();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", back);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", back);
      window.removeEventListener("online", online);
      keeper.close();
    };
  }, [keeper]);
  return { ...view, keeper };
}
export type Draft<T extends object> = ReturnType<typeof useDraft<T>>;

const text = (value: unknown) => (typeof value === "string" ? value : "");
/** A form with a single box to write in. */
export const justText = (blank = ""): DraftKind<{ text: string }> => ({
  blank: { text: blank },
  worth: (d) => d.text.trim() !== "",
  read: (stored) => ({ text: text(stored.text) }),
  fromText: (found) => ({ text: found }),
});
