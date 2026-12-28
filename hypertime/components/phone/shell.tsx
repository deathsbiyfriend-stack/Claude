"use client";
import { Check, ChevronUp, LogOut, X, Zap } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Paint, Skin } from "@/lib/phone/skins";
import type { Mine } from "@/lib/phone/view";
import { cn } from "@/lib/utils";
import { Face, hour, Tick } from "./bits";
import { Count } from "./icons";
import { useBanner, useNow, usePhone } from "./use-phone";
import { Wall } from "./wall";

/** Back to the page on the forum somebody came from. */
export function useExit() {
  const router = useRouter();
  return () => {
    let from: string | null = null;
    try {
      from = sessionStorage.getItem("hyper-phone-from");
    } catch {}
    router.push(from?.startsWith("/") && !from.startsWith("//") && !from.startsWith("/phone") ? from : "/");
  };
}

/** The site's own colour names, filled in by the phone, so that everything on the screen follows the skin. */
const vars = (c: Paint) =>
  ({
    "--p-bg": c.bg, "--p-ink": c.ink, "--p-a": c.accent, "--p-b": c.accent2, "--p-on": c.on, "--p-link": c.accentInk, "--p-raised": c.raised, "--p-line": c.line,
    "--p-font": c.font, "--p-scale": c.fontScale, "--p-head": c.head, "--p-head-scale": c.headScale,
    "--background": c.bg, "--card": c.card, "--popover": c.card, "--foreground": c.ink, "--card-foreground": c.ink, "--popover-foreground": c.ink,
    "--muted": c.raised, "--accent": c.raised, "--secondary": c.raised, "--muted-foreground": c.muted, "--border": c.line, "--input": c.line,
    "--primary": c.accent, "--primary-foreground": c.on, "--link": c.accentInk, "--ring": c.accentInk, "--destructive": c.bad, "--good": c.good, "--gold": c.accent, "--gold-ink": c.accentInk,
    colorScheme: c.light ? "light" : "dark",
  }) as CSSProperties;

/**
 * The thing itself: a case on a desk for wide screens, and nothing but the screen on a real phone. `glass` is handed to
 * whatever opens over a screen, so that sheets and menus stay inside the phone.
 */
export function Device({ skin, colors, glass, children, aside }: { skin: Skin; colors: Paint; glass: (el: HTMLElement | null) => void; children: ReactNode; aside?: ReactNode }) {
  const exit = useExit();
  const drag = useRef<{ y: number; id: number } | null>(null);
  const [pull, setPull] = useState(0);
  const away = pull > 84;
  // A keyboard on the screen covers the page instead of making it smaller, so the phone makes itself smaller.
  const world = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      const el = world.current;
      if (!el) return;
      const covered = window.innerHeight - view.height > 80 && view.scale < 1.05;
      el.style.height = covered ? `${view.height}px` : "";
      el.style.top = covered ? `${view.offsetTop}px` : "";
      el.dataset.keys = covered ? "on" : "";
    };
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, []);
  return (
    <div ref={world} className="ph-world" style={vars(colors)}>
      <div className="ph-room">
        <div className="ph-device" data-bezel={skin.bezel}>
          <span className="ph-case" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <div ref={glass} className="ph-glass" data-skin={skin.key} style={pull > 0 ? { transform: `translateY(${pull * 0.55}px) scale(${1 - pull / 2600})`, borderRadius: "2rem" } : undefined}>
            {children}
            {/* Pulling down from the very top puts the phone away. Only for fingers: a mouse has the button beside the phone. */}
            <div
              className="ph-pull"
              aria-hidden
              onPointerDown={(e) => {
                if (e.pointerType === "mouse") return;
                drag.current = { y: e.clientY, id: e.pointerId };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => drag.current && setPull(Math.max(0, Math.min(200, e.clientY - drag.current.y)))}
              onPointerUp={() => {
                drag.current = null;
                if (away) exit();
                setPull(0);
              }}
              onPointerCancel={() => {
                drag.current = null;
                setPull(0);
              }}
            />
          </div>
          {pull > 12 && <p className="ph-pulled">{away ? "Let go to leave the phone" : "Pull down to leave the phone"}</p>}
        </div>
        <div className="ph-aside">
          <button type="button" className="ph-exit" onClick={exit}>
            <X className="size-5" /> Leave the phone
          </button>
          {aside}
        </div>
      </div>
    </div>
  );
}

export function StatusBar({ over, children, signal, battery }: { /** On top of a wallpaper. */ over?: boolean; children?: ReactNode; signal: 0 | 1 | 3; battery?: { level: number; fighting: boolean } }) {
  const now = useNow();
  return (
    <div className={cn("ph-status", over && "ph-over")}>
      <time className="num font-bold" suppressHydrationWarning>
        {now ? hour(now) : " "}
      </time>
      <span className="ph-notch" aria-hidden />
      <div className="flex items-center justify-end gap-[0.5em]">
        <span role="img" aria-label={signal === 3 ? "Connected" : signal === 1 ? "Reconnecting" : "No signal"} title={signal === 3 ? "Connected: new things arrive by themselves" : signal === 1 ? "Reconnecting. The phone looks for news every half a minute" : "No signal"}>
          <svg viewBox="0 0 16 12" className="h-[0.8em] w-auto" fill="currentColor">
            {[0, 1, 2].map((i) => (
              <rect key={i} x={i * 6} y={8 - i * 4} width="4" height={4 + i * 4} rx="1" opacity={signal > i ? 1 : 0.3} />
            ))}
          </svg>
        </span>
        {battery && (
          <span className={cn("flex items-center gap-[0.25em]", battery.fighting && battery.level <= 25 && "text-destructive")} role="img" aria-label={battery.fighting ? `${battery.level} percent of their energy left in the fight` : "Battery full"} title={battery.fighting ? `In a fight, with ${battery.level}% of their energy left` : "Rested. In a fight this shows the energy your character has left"}>
            {battery.fighting && <Zap className="size-[0.85em] fill-current" />}
            <svg viewBox="0 0 27 13" className="h-[0.85em] w-auto" fill="none">
              <rect x="0.75" y="0.75" width="22.5" height="11.5" rx="3" stroke="currentColor" strokeWidth="1.5" opacity="0.65" />
              <rect x="2.8" y="2.8" width={Math.max(1.5, (18.4 * battery.level) / 100)} height="7.4" rx="1.5" fill="currentColor" />
              <path d="M25 4.5v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
            </svg>
          </span>
        )}
        {children}
      </div>
    </div>
  );
}

const unreadOn = (a: Mine) => a.unread.pulse + a.unread.messages;
/** Everybody whose phone this could be. The one in your hand is ticked. */
export function Switcher() {
  const { me, accounts, pickUp, box } = usePhone();
  const exit = useExit();
  const elsewhere = accounts.filter((a) => a.id !== me.id).reduce((n, a) => n + unreadOn(a), 0);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className="ph-switch relative rounded-full" aria-label={`Holding ${me.name}'s phone. Change character.${elsewhere > 0 ? ` ${elsewhere} unread on your other phones.` : ""}`}>
        <Face face={me} size={27} />
        {elsewhere > 0 && <span className="absolute -right-0.5 -bottom-0.5 size-[0.7em] rounded-full border-2 border-background bg-destructive" />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal container={box}>
        <DropdownMenu.Content align="end" sideOffset={8} collisionBoundary={box} collisionPadding={10} className="ph-menu z-40 w-[17.5em]">
          <DropdownMenu.Label className="px-[0.9em] pt-[0.7em] pb-[0.3em] text-[0.8em] font-semibold text-muted-foreground">Whose phone?</DropdownMenu.Label>
          <div className="max-h-[19em] overflow-y-auto overscroll-contain">
            {accounts.map((a) => (
              <DropdownMenu.Item key={a.id} className="ph-row outline-none data-highlighted:bg-accent" onSelect={() => a.id !== me.id && pickUp(a.id)} aria-current={a.id === me.id || undefined}>
                <Face face={a} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate leading-tight font-bold">{a.name}</span>
                  <span className="block truncate text-[0.85em] text-muted-foreground">@{a.handle}</span>
                </span>
                {a.id === me.id ? <Check className="size-[1.3em] text-(--p-link)" aria-label="In your hand" /> : unreadOn(a) > 0 && <Count n={unreadOn(a)} />}
              </DropdownMenu.Item>
            ))}
          </div>
          <DropdownMenu.Item className="ph-row border-t font-semibold outline-none data-highlighted:bg-accent" onSelect={exit}>
            <LogOut className="ml-[0.45em] size-[1.3em]" /> Back to the forum
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function Wallpaper({ me, skin, dim }: { me: Mine | null; skin: Skin; dim?: boolean }) {
  return (
    <div className="ph-wall" data-dim={dim || undefined} aria-hidden>
      {me?.wallpaper ? <Image src={me.wallpaper.src} alt="" fill sizes="(min-width: 640px) 420px, 100vw" className="object-cover" priority /> : <Wall kind={skin.wall} />}
      <span className="ph-shade absolute inset-0" />
    </div>
  );
}

const longDate = (now: number) => new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
/** The first thing on it, once each visit: the time, and who has been trying to reach you. */
export function LockScreen({ onOpen }: { onOpen: (as?: Mine) => void }) {
  const { me, accounts, skin } = usePhone();
  const now = useNow();
  const start = useRef<number | null>(null);
  const [lift, setLift] = useState(0);
  const waiting = accounts.filter((a) => unreadOn(a) > 0);
  const said = (a: Mine) => [a.unread.messages > 0 && `${a.unread.messages} new ${a.unread.messages === 1 ? "message" : "messages"}`, a.unread.pulse > 0 && `${a.unread.pulse} on Pulse`].filter(Boolean).join(", ");
  return (
    <div
      className="ph-lock absolute inset-0 z-20 flex flex-col"
      style={lift > 0 ? { transform: `translateY(${-lift}px)` } : undefined}
      onPointerDown={(e) => void (start.current = e.clientY)}
      onPointerMove={(e) => start.current !== null && setLift(Math.max(0, start.current - e.clientY))}
      onPointerUp={() => {
        start.current = null;
        if (lift > 90) onOpen();
        setLift(0);
      }}
      onPointerCancel={() => {
        start.current = null;
        setLift(0);
      }}
    >
      <Wallpaper me={me} skin={skin} />
      <div className="ph-over relative z-10 flex min-h-0 flex-1 flex-col items-center px-[1.1em] pt-[4.5em] pb-[1.2em]">
        <p className="ph-clock ph-head" suppressHydrationWarning>
          {now ? hour(now) : "--:--"}
        </p>
        <p className="text-[1.05em] font-semibold" suppressHydrationWarning>
          {now ? longDate(now) : " "}
        </p>
        <ul className="mt-auto mb-[1.4em] grid w-full gap-[0.5em]">
          {waiting.slice(0, 4).map((a) => (
            <li key={a.id}>
              <button type="button" className="ph-glassy flex w-full items-center gap-[0.75em] px-[0.9em] py-[0.7em] text-left" onClick={() => onOpen(a)}>
                <Face face={a} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{a.name}</span>
                  <span className="block truncate text-[0.88em]">{said(a)}</span>
                </span>
                <Count n={unreadOn(a)} />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="ph-open grid justify-items-center gap-[0.2em] rounded-md px-[1.5em] py-[0.5em] font-semibold" onClick={() => onOpen()}>
          <ChevronUp className="ph-nudge size-[1.5em]" />
          Open {me.name}&apos;s phone
        </button>
      </div>
    </div>
  );
}

/** What comes in while you are somewhere else on the phone. */
export function BannerSpot() {
  const { hush, go, pickUp, me } = usePhone();
  const banner = useBanner();
  const start = useRef(0);
  if (!banner) return <div role="status" className="sr-only" />;
  const { title, text, face, href, as, bad } = banner;
  const open = () => {
    hush();
    if (as && as !== me.id) pickUp(as, href);
    else if (href) go(href);
  };
  const Tag = href ? "button" : "div";
  return (
    <div role={bad ? "alert" : "status"} className="absolute inset-x-[0.6em] top-[2.6em] z-50" key={banner.id}>
      <div className="ph-banner flex items-center" data-bad={bad || undefined} onPointerDown={(e) => void (start.current = e.clientY)} onPointerUp={(e) => start.current - e.clientY > 14 && hush()}>
        <Tag type={href ? "button" : undefined} className="flex min-w-0 flex-1 items-center gap-[0.75em] py-[0.7em] pl-[0.85em] text-left" onClick={href ? open : undefined}>
          {face && <Face face={face} size={36} />}
          <span className="min-w-0 flex-1">
            <span className="block truncate leading-tight font-bold">
              {title}
              {face && "verified" in face && (face as Mine).verified && <Tick />}
            </span>
            <span className="line-clamp-2 text-[0.9em] leading-snug">{text}</span>
          </span>
        </Tag>
        <button type="button" className="ph-tap shrink-0" onClick={hush} aria-label="Hide this">
          <X className="size-[1.1em]" />
        </button>
      </div>
    </div>
  );
}
