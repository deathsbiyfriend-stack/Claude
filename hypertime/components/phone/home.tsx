"use client";
import { useMemo, type ReactNode } from "react";
import Link from "@/components/link";
import { cut } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Ago, Faces, hour } from "./bits";
import { APP_NAMES, AppIcon, type AppKey } from "./icons";
import { Wallpaper } from "./shell";
import { Swipe } from "./swipe";
import { useData, useNow, usePhone, type HomeData } from "./use-phone";

/** How busy Pulse was, hour by hour, drawn the way a heart monitor would. A quiet hour is a flat line. */
export function Heartbeat({ hours, className, still }: { hours: number[]; className?: string; still?: boolean }) {
  const line = useMemo(() => {
    const top = Math.max(3, ...hours);
    const step = 240 / hours.length;
    return hours.reduce((d, n, i) => {
      const x = i * step;
      const h = n === 0 ? 0 : 5 + (n / top) * 13;
      const at = (p: number, y: number) => `L${(x + step * p).toFixed(1)} ${(20 - y).toFixed(1)}`;
      return d + (h === 0 ? at(1, 0) : at(0.28, 0) + at(0.38, h * 0.22) + at(0.46, -h * 0.3) + at(0.56, h) + at(0.68, -h * 0.5) + at(0.76, 0) + at(1, 0));
    }, "M0 20");
  }, [hours]);
  const total = hours.reduce((a, b) => a + b, 0);
  return (
    <svg viewBox="0 0 240 30" preserveAspectRatio="none" className={cn("ph-beat", className)} role="img" aria-label={total === 0 ? "Pulse has been quiet for a day" : `Pulse over the last 24 hours: ${total} posts, comments and likes`}>
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity="0.4" />
      {!still && <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="ph-trace" pathLength={100} />}
    </svg>
  );
}

const greeting = (now: number, name: string) => {
  const h = new Date(now).getHours();
  return `${h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"}, ${name}`;
};

function Icon({ app, badge, to, away }: { app: AppKey; badge?: number; to: string; /** A page of the forum, not a screen of the phone. */ away?: boolean }) {
  const { go, skin } = usePhone();
  const body = (
    <>
      <AppIcon app={app} look={skin.icons} badge={badge} />
      <span className="ph-name">{APP_NAMES[app]}</span>
      {badge ? <span className="sr-only">, {badge} unread</span> : null}
    </>
  );
  return away ? (
    <Link href={to} className="ph-app">
      {body}
    </Link>
  ) : (
    <a href={to} className="ph-app" onClick={(e) => (e.preventDefault(), go(to))}>
      {body}
    </a>
  );
}

/** What was just swiped away, and how new it was, so that an answer from before that does not bring it back. */
const swiped = new Map<string, string>();
const NEWS = "news";

export function Home() {
  const { me, skin, go, store, call, attempt } = usePhone();
  const { data } = useData<HomeData>("home");
  const now = useNow();
  const up = (key: string, at: string) => (swiped.get(`${me.id} ${key}`) ?? "") < at;
  const headlineAt = data?.headline?.at ?? "";
  const news = Boolean(data?.news) && up(NEWS, headlineAt || "0");
  const chats = data?.chats.filter((c) => up(c.id, c.at)) ?? [];
  const clear = (what: { news?: boolean; chats?: typeof chats }) =>
    void attempt(async () => {
      const gone: [string, string][] = [...(what.news ? [[NEWS, headlineAt || "0"] as [string, string]] : []), ...(what.chats ?? []).map((c): [string, string] => [c.id, c.at])];
      for (const [key, at] of gone) swiped.set(`${me.id} ${key}`, at);
      store.set<HomeData>("home", (d) => ({ ...d }));
      try {
        await call("home", { method: "POST", json: { ...(what.news && { news: data?.headline?.at ?? null }), chats: (what.chats ?? []).map((c) => ({ id: c.id, at: c.at })) } });
      } catch (e) {
        for (const [key] of gone) swiped.delete(`${me.id} ${key}`);
        store.set<HomeData>("home", (d) => ({ ...d }));
        throw e;
      }
    });
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <Wallpaper me={me} skin={skin} />
      <div className="ph-over ph-scroll relative z-10 flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-[1.25em] pt-[1.6em]">
        <p className="ph-clock ph-head" data-small suppressHydrationWarning>
          {now ? hour(now) : "--:--"}
        </p>
        <div className="flex min-h-[2em] items-center gap-[0.8em]">
          <h1 className="min-w-0 flex-1 text-[1.05em] font-semibold" suppressHydrationWarning>
            {now ? greeting(now, me.name) : me.name}
          </h1>
          {Number(news) + chats.length > 1 && (
            <button type="button" className="ph-glassy ph-clear" onClick={() => clear({ news, chats })} aria-label="Clear everything on the home screen">
              Clear
            </button>
          )}
        </div>

        <div className="mt-[1.05em]">
          {news && (
            <Swipe onGone={() => clear({ news: true })} label="Clear the Pulse card">
              <Widget to="/phone/pulse" label="Pulse">
                <div className="flex items-center gap-[0.8em]">
                  <Heartbeat hours={data?.beat ?? Array<number>(24).fill(0)} className="h-[1.9em] min-w-0 flex-1" />
                  <p className="num shrink-0 text-[0.88em] font-semibold">{data ? (data.pulse === 0 ? "Quiet today" : `${data.pulse} ${data.pulse === 1 ? "post" : "posts"} today`) : " "}</p>
                </div>
                {data?.headline && (
                  <p className="mt-[0.5em] line-clamp-2 text-[0.93em] leading-snug">
                    <b>{data.headline.author.name}:</b> {cut(data.headline.text, 130)}
                  </p>
                )}
              </Widget>
            </Swipe>
          )}
          {chats.length > 0 && (
            <div className="ph-latest">
              {chats.map((c) => (
                <Swipe key={c.id} onGone={() => clear({ chats: [c] })} label={`Clear ${c.title}`}>
                  <a href={`/phone/messages/${c.id}`} onClick={(e) => (e.preventDefault(), go(`/phone/messages/${c.id}`))} className="ph-glassy flex items-center gap-[0.7em] px-[0.9em] py-[0.65em]">
                    <Faces faces={c.faces} picture={c.picture} size={32} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="flex gap-[0.5em]">
                        <b className="min-w-0 flex-1 truncate">{c.title}</b>
                        <Ago at={c.at} className="text-[0.82em]" />
                      </span>
                      <span className={cn("block truncate text-[0.88em]", c.unread > 0 && "font-bold")}>{c.last?.text ?? "Say hello"}</span>
                    </span>
                  </a>
                </Swipe>
              ))}
            </div>
          )}
        </div>

        <nav aria-label="Apps" className="mt-auto grid grid-cols-4 gap-x-[0.4em] gap-y-[1em] pt-[1.5em] pb-[1.1em]">
          {me.characterId && <Icon app="sheet" to={`/characters/${me.characterId}`} away />}
          {me.team && <Icon app="team" to={`/factions/${me.team.slug}`} away />}
          <Icon app="atlas" to="/maps" away />
          <Icon app="stream" to="/timeline" away />
          <Icon app="codex" to="/codex" away />
          <Icon app="forum" to="/boards" away />
          <Icon app="wanted" to="/wanted" away />
          <Icon app="roster" to="/roster" away />
          <Icon app="shop" to="/shop" away />
        </nav>
      </div>
      <nav aria-label="Dock" className="ph-dock relative z-10">
        <Icon app="pulse" to="/phone/pulse" badge={me.unread.pulse} />
        <Icon app="messages" to="/phone/messages" badge={me.unread.messages} />
        <Icon app="photos" to="/phone/photos" />
        <Icon app="settings" to="/phone/settings" />
      </nav>
    </div>
  );
}

function Widget({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  const { go } = usePhone();
  return (
    <a href={to} aria-label={label} className="ph-glassy block px-[0.95em] py-[0.8em]" onClick={(e) => (e.preventDefault(), go(to))}>
      {children}
    </a>
  );
}
