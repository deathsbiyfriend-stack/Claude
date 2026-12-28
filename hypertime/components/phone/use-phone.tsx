"use client";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useCalm } from "@/components/providers/motion-provider";
import { useConnected } from "@/components/providers/socket-provider";
import { api, errorMessage } from "@/lib/client";
import { paint, skinOf, type Paint, type Skin } from "@/lib/phone/skins";
import type { ChatLine, Mine, PostView } from "@/lib/phone/view";
import { Store } from "./store";

export type Shelf = { owned: string[]; prices: Record<string, { id: string; cost: number }> };
export type HomeData = { headline: PostView | null; /** Whether the Pulse card is up: not after it was swiped away, until the next headline. */ news: boolean; chats: ChatLine[]; beat: number[]; pulse: number };
export type Boot = { accounts: Mine[]; activeId: string | null; first: { path: string; data: unknown } | null; dark: boolean; tier: number; coins: number; /** Shows the lock screen first. */ locked: boolean; /** A character who is still with the moderators, when there is no phone yet. */ waiting: string | null };
type Init = { method?: "GET" | "POST" | "PATCH" | "DELETE"; json?: unknown; form?: FormData };
export type Banner = { id: number; title: string; text: string; face?: Mine | { name: string; avatar: string | null; handle: string; desk: boolean }; href?: string; as?: string; bad?: boolean };

type Phone = {
  me: Mine;
  accounts: Mine[];
  store: Store;
  skin: Skin;
  colors: Paint;
  calm: boolean;
  online: boolean;
  boot: Boot;
  path: string;
  /** How the screen that is on now was reached, for the way it comes in. */
  dir: "in" | "out" | "fade";
  go: (to: string, how?: { replace?: boolean }) => void;
  back: (up: string) => void;
  call: <T = { ok: true }>(path: string, init?: Init) => Promise<T>;
  pickUp: (id: string, then?: string) => void;
  putDown: () => void;
  saw: (account: Mine) => void;
  recount: () => void;
  tell: (banner: Omit<Banner, "id">) => void;
  /** Runs something, and says so at the top of the phone when it does not work. */
  attempt: <T>(work: () => Promise<T>) => Promise<T | undefined>;
  hush: () => void;
  box: HTMLElement | null;
};
const PhoneContext = createContext<Phone | null>(null);
/** On its own, so that a banner coming in does not draw the whole screen again. */
const BannerContext = createContext<Banner | null>(null);
export const useBanner = () => useContext(BannerContext);
export function usePhone(): Phone {
  const phone = useContext(PhoneContext);
  if (!phone) throw new Error("usePhone needs PhoneProvider above it.");
  return phone;
}

/**
 * How many screens this visit has opened: with none behind it, the back arrow goes up a level instead of leaving the
 * phone. And the timer that puts several requests for the numbers together. There is one phone on a page, so they live here.
 */
const trail: { behind: number; count?: ReturnType<typeof setTimeout> } = { behind: 0 };
/** How deep a screen is. Going deeper slides in from the right, and coming back from the left. */
const depth = (path: string) => {
  const parts = path.split("/").slice(2);
  if (parts.length === 0) return 0;
  if (parts.length === 1) return 1;
  return parts[0] === "pulse" && ["explore", "notifications"].includes(parts[1]) ? 1 : parts.length;
};
const app = (path: string) => path.split("/")[2] ?? "";

/** Everything the screens share: who is holding the phone, where they are in it, and what it knows. */
export function PhoneProvider({ boot, box, children, fallback }: { boot: Boot; box: HTMLElement | null; children: ReactNode; /** When nobody is holding one. */ fallback: (accounts: Mine[], pickUp: (id: string) => void) => ReactNode }) {
  const path = usePathname();
  const calm = useCalm();
  const online = useConnected();
  const [accounts, setAccounts] = useState(boot.accounts);
  const [activeId, setActiveId] = useState(boot.activeId);
  const [banner, setBanner] = useState<Banner | null>(null);

  // One shelf of answers for each account, so that changing character is instant and nothing gets mixed up.
  const [stores] = useState(() => {
    const all = new Map<string, Store>();
    const of = (id: string) => {
      const store = all.get(id) ?? new Store((p) => api(`/api/phone/${p}`, { headers: { "x-phone": id } }));
      all.set(id, store);
      return store;
    };
    if (boot.activeId && boot.first) of(boot.activeId).seed(boot.first.path, boot.first.data);
    return of;
  });
  const me = accounts.find((a) => a.id === activeId) ?? null;
  const store = stores(me?.id ?? "none");

  const [seen, setSeen] = useState<{ path: string; dir: Phone["dir"] }>({ path, dir: "fade" });
  if (seen.path !== path) setSeen({ path, dir: app(seen.path) !== app(path) && depth(path) > 0 && depth(seen.path) > 0 ? "fade" : depth(path) > depth(seen.path) ? "in" : depth(path) < depth(seen.path) ? "out" : "fade" });

  useEffect(() => {
    trail.behind = 0;
    const popped = () => void (trail.behind = Math.max(0, trail.behind - 1));
    window.addEventListener("popstate", popped);
    return () => window.removeEventListener("popstate", popped);
  }, []);
  const go = useCallback<Phone["go"]>((to, { replace } = {}) => {
    if (to === window.location.pathname + window.location.search) return;
    if (replace) return window.history.replaceState(null, "", to);
    trail.behind += 1;
    window.history.pushState(null, "", to);
  }, []);
  const back = useCallback<Phone["back"]>((up) => (trail.behind > 0 ? window.history.back() : window.history.replaceState(null, "", up)), []);

  const hush = useCallback(() => setBanner(null), []);
  const tell = useCallback<Phone["tell"]>((b) => setBanner({ ...b, id: Date.now() + Math.random() }), []);
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(hush, banner.bad ? 6000 : 5000);
    return () => clearTimeout(timer);
  }, [banner, hush]);
  const attempt = useCallback<Phone["attempt"]>(
    async (work) => {
      try {
        return await work();
      } catch (e) {
        tell({ title: "That did not work", text: errorMessage(e), bad: true });
        return undefined;
      }
    },
    [tell],
  );

  const id = activeId ?? "";
  const call = useCallback(<T,>(p: string, init: Init = {}) => api<T>(`/api/phone/${p}`, { ...init, headers: { "x-phone": id } }), [id]);
  const recount = useCallback(() => {
    clearTimeout(trail.count);
    trail.count = setTimeout(() => void api<{ accounts: Mine[] }>("/api/phone/accounts").then((r) => setAccounts(r.accounts), () => undefined), 350);
  }, []);
  useEffect(() => () => clearTimeout(trail.count), []);

  const pickUp = useCallback<Phone["pickUp"]>(
    (next, then = "/phone") => {
      setActiveId(next);
      setBanner(null);
      go(then);
      void api("/api/phone/active", { method: "PATCH", json: { accountId: next } }).catch(() => undefined);
    },
    [go],
  );
  const putDown = useCallback(() => {
    setActiveId(null);
    go("/phone");
    void api("/api/phone/active", { method: "PATCH", json: { accountId: null } }).catch(() => undefined);
  }, [go]);
  const saw = useCallback((account: Mine) => setAccounts((all) => all.map((a) => (a.id === account.id ? account : a))), []);

  // Without the live connection the phone asks every half a minute, and always when somebody comes back to it.
  useEffect(() => {
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      void store.refresh();
      recount();
    };
    window.addEventListener("focus", ask);
    const timer = online ? undefined : setInterval(ask, 30_000);
    return () => {
      window.removeEventListener("focus", ask);
      clearInterval(timer);
    };
  }, [store, online, recount]);
  // Whatever happened while it was down is asked for once it is up again.
  const was = useRef(true);
  useEffect(() => {
    if (online && !was.current) {
      void store.refresh();
      recount();
    }
    was.current = online;
  }, [online, store, recount]);

  const skin = skinOf(me?.skin)!;
  const colors = useMemo(() => paint(skinOf(me?.skin) ?? skinOf("borderless")!, me?.accent ?? null, boot.dark), [me?.skin, me?.accent, boot.dark]);
  const value = useMemo<Phone | null>(() => me && { me, accounts, store, skin, colors, calm, online, boot, path, dir: seen.dir, go, back, call, pickUp, putDown, saw, recount, tell, attempt, hush, box }, [me, accounts, store, skin, colors, calm, online, boot, path, seen.dir, go, back, call, pickUp, putDown, saw, recount, tell, attempt, hush, box]);
  // Everything a screen has typed or opened belongs to one account, so a change of character starts them all afresh.
  return value ? (
    <PhoneContext.Provider value={value}>
      <BannerContext.Provider value={banner}>{children}</BannerContext.Provider>
    </PhoneContext.Provider>
  ) : fallback(accounts, pickUp);
}

/** One answer from the server: what is known already straight away, and a newer one as soon as it is here. */
export function useData<T>(path: string | null, fresh = 4000) {
  const { store } = usePhone();
  const entry = useSyncExternalStore(
    useCallback((tell) => store.on(path, tell), [store, path]),
    () => store.get(path),
    () => store.get(path),
  );
  useEffect(() => {
    if (path !== null) void store.load(path, fresh);
  }, [store, path, fresh]);
  return { data: entry.data as T | undefined, error: entry.data === undefined ? entry.error : undefined, reload: () => (path === null ? Promise.resolve() : store.load(path)) };
}

/** The time, looked at every five seconds, and nothing at all until the browser has taken over from the server. */
let tick = 0;
let ticking: ReturnType<typeof setInterval> | undefined;
const tickers = new Set<() => void>();
function watchClock(tell: () => void) {
  tickers.add(tell);
  if (!ticking) {
    tick = Date.now();
    ticking = setInterval(() => {
      tick = Date.now();
      tickers.forEach((t) => t());
    }, 5000);
  }
  return () => {
    tickers.delete(tell);
    if (tickers.size > 0) return;
    clearInterval(ticking);
    ticking = undefined;
  };
}
export const useNow = () => useSyncExternalStore(watchClock, () => (tick ||= Date.now()), () => 0);
