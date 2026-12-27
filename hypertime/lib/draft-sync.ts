/**
 * Works out which copy of an unfinished piece of writing to show, when this device and the account both have one.
 * Pure, so it can be tested without a browser. components/use-draft.ts does the saving.
 */
export type LocalDraft<T> = {
  data: T;
  /** When the account last had exactly this copy, or null if it never did. The server's own words, so clocks never have to agree. */
  synced: string | null;
  /** Something was typed since then. */
  dirty: boolean;
  /** Another version of it, from a time when two devices were both at work. */
  other?: T | null;
};
/** How long unfinished writing waits for somebody who never comes back to it. */
export const DRAFT_DAYS = 90;

/** What the account has. No data means it was sent, or thrown away, on another device. */
export type SavedDraft<T> = { data: T | null; savedAt: string };

export type Verdict<T> =
  /** Show what is on this device. `push` when the account does not have it yet. `other` is a different copy they may want instead. */
  | { keep: "local"; push: boolean; other: T | null }
  | { keep: "account"; data: T }
  | { keep: "nothing" };

export function reconcile<T>(local: LocalDraft<T> | null, saved: SavedDraft<T> | null, same: (a: T, b: T) => boolean): Verdict<T> {
  if (!local) return saved?.data ? { keep: "account", data: saved.data } : { keep: "nothing" };
  if (!saved) return { keep: "local", push: true, other: null };
  if (local.synced === saved.savedAt) return { keep: "local", push: local.dirty, other: null };
  // The account moved on since this device last looked.
  if (!local.dirty) return saved.data ? { keep: "account", data: saved.data } : { keep: "nothing" };
  // Both did. Nobody loses anything: this device keeps what was typed on it, and the other copy is one press away.
  return { keep: "local", push: true, other: saved.data && !same(saved.data, local.data) ? saved.data : null };
}

/** The same words whatever order the fields come in, because the database does not keep the order. */
export const inOrder = (value: unknown): string => JSON.stringify(value, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** Reads what is in the browser's storage. Before drafts were on the account it held only the words. */
export function readLocal<T extends object>(raw: string | null, fromText: (text: string) => T): LocalDraft<T> | null {
  if (!raw) return null;
  try {
    const found: unknown = JSON.parse(raw);
    if (found && typeof found === "object" && "data" in found && "dirty" in found) {
      const { data, synced, dirty, other } = found as LocalDraft<T>;
      if (!data || typeof data !== "object") return null;
      return { data, synced: typeof synced === "string" ? synced : null, dirty: Boolean(dirty), ...(other && typeof other === "object" && { other }) };
    }
  } catch {}
  return { data: fromText(raw), synced: null, dirty: true };
}
