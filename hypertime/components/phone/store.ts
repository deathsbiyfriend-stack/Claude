"use client";
import { errorMessage } from "@/lib/client";
import type { PostView } from "@/lib/phone/view";

/**
 * What the phone has already heard from the server, for one account. Screens show it at once and ask again behind it, so
 * that going back never means waiting. Nothing is kept once the page is closed.
 */
type Entry = { data?: unknown; error?: string; at: number };
type Ask = (path: string) => Promise<unknown>;
const EMPTY: Entry = { at: 0 };

export class Store {
  private entries = new Map<string, Entry>();
  private asking = new Map<string, Promise<void>>();
  /** What changed while its answer was on the way. That answer may be older than the change, so it is asked for once more. */
  private again = new Set<string>();
  private listeners = new Map<string, Set<() => void>>();
  constructor(private ask: Ask) {}

  get = (path: string | null) => (path === null ? EMPTY : (this.entries.get(path) ?? EMPTY));
  on(path: string | null, listener: () => void) {
    if (path === null) return () => undefined;
    const set = this.listeners.get(path) ?? new Set();
    this.listeners.set(path, set.add(listener));
    return () => void set.delete(listener);
  }
  private put(path: string, entry: Entry) {
    this.entries.set(path, entry);
    this.listeners.get(path)?.forEach((tell) => tell());
  }
  set<T>(path: string, change: (data: T) => T) {
    const entry = this.entries.get(path);
    if (this.asking.has(path)) this.again.add(path);
    if (entry?.data !== undefined) this.put(path, { ...entry, data: change(entry.data as T) });
  }
  seed = (path: string, data: unknown) => this.put(path, { data, at: Date.now() });
  drop = (path: string) => void this.entries.delete(path);

  /** Asks the server, unless the answer is only a few seconds old or already on its way. */
  load(path: string, fresh = 0): Promise<void> {
    const entry = this.entries.get(path);
    if (entry?.data !== undefined && Date.now() - entry.at < fresh) return Promise.resolve();
    const already = this.asking.get(path);
    if (already) {
      if (fresh === 0) this.again.add(path);
      return already;
    }
    const work = this.ask(path)
      .then((data) => {
        const now = this.entries.get(path)?.data;
        if (now === undefined || !this.again.has(path)) this.put(path, { data: merge(now, data), at: Date.now() });
      })
      .catch((e: unknown) => this.put(path, { ...this.entries.get(path), error: errorMessage(e), at: 0 }))
      .finally(() => {
        this.asking.delete(path);
        if (this.again.delete(path)) void this.load(path);
      });
    this.asking.set(path, work);
    return work;
  }
  /** Everything some screen is showing at this moment. */
  refresh = () => Promise.all([...this.listeners].filter(([, set]) => set.size > 0).map(([path]) => this.load(path)));
  /** Asks again for exactly this one, on the same terms. */
  touch(path: string) {
    const entry = this.entries.get(path);
    if (entry) this.entries.set(path, { ...entry, at: 0 });
    if (this.listeners.get(path)?.size) void this.load(path);
  }
  /** Asks again for whatever starts with this: now if it is on screen, otherwise the next time it is. */
  stale(start: string) {
    for (const [path, entry] of this.entries) if (path.startsWith(start)) this.entries.set(path, { ...entry, at: 0 });
    for (const [path, set] of this.listeners) if (path.startsWith(start) && set.size > 0) void this.load(path);
  }
  /** The next page of a list, put behind what is there. */
  async more(path: string, key: ListKey, after = "before") {
    const list = (this.entries.get(path)?.data as Lists | undefined)?.[key];
    if (!list?.length) return;
    const edge = after === "before" && key === "messages" ? list[0] : list[list.length - 1];
    const next = (await this.ask(`${path}${path.includes("?") ? "&" : "?"}${after}=${edge.id}`)) as Lists;
    this.set<Lists>(path, (now) => {
      const have = new Set(now[key]!.map((x) => x.id));
      const fresh = next[key]!.filter((x) => !have.has(x.id));
      return { ...now, more: next.more, [key]: key === "messages" ? [...fresh, ...now[key]!] : [...now[key]!, ...fresh] };
    });
  }
  /** Changes one post wherever it is on show. Null takes it away. */
  post(id: string, change: (post: PostView) => PostView | null) {
    for (const [path, { data }] of this.entries) {
      const d = data as { posts?: PostView[]; post?: PostView } | undefined;
      if (d?.posts?.some((p) => p.id === id)) this.set(path, () => ({ ...d, posts: d.posts!.flatMap((p) => (p.id === id ? (change(p) ?? []) : [p])) }));
      else if (d?.post?.id === id) {
        const next = change(d.post);
        if (next) this.set(path, () => ({ ...d, post: next }));
        else this.entries.delete(path);
      }
    }
  }
}

type ListKey = "posts" | "comments" | "replies" | "messages" | "notes" | "photos";
type Lists = Partial<Record<ListKey, { id: string }[]>> & { more?: boolean };
const KEYS: ListKey[] = ["posts", "replies", "messages", "notes", "photos"];

/** A list that was read further down keeps those pages when only its first one is asked for again. */
export function merge(old: unknown, next: unknown): unknown {
  const [a, b] = [old as Lists | undefined, next as Lists];
  const key = a && KEYS.find((k) => Array.isArray(a[k]) && Array.isArray(b?.[k]));
  if (!a || !key) return next;
  const [was, now] = [a[key]!, b[key]!];
  if (was.length <= now.length || now.length === 0) return next;
  const have = new Set(now.map((x) => x.id));
  // Messages come oldest first, everything else newest first.
  const at = key === "messages" ? was.findIndex((x) => x.id === now[0].id) : was.findIndex((x) => x.id === now[now.length - 1].id);
  if (at < 0) return next;
  const rest = (key === "messages" ? was.slice(0, at) : was.slice(at + 1)).filter((x) => !have.has(x.id));
  return { ...b, more: a.more, [key]: key === "messages" ? [...rest, ...now] : [...now, ...rest] };
}
