"use client";
import { ArrowLeft, BadgeCheck, ImagePlus, Play, X } from "lucide-react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type PointerEvent as Point, type ReactNode } from "react";
import { IMAGE_TYPES } from "@/components/image-upload";
import Link from "@/components/link";
import type { Face as FaceType, Picture } from "@/lib/phone/view";
import { LIMITS, words } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Film } from "./film";
import { DeskMark } from "./icons";
import { useNow, usePhone } from "./use-phone";

// ---- People

const TINTS = ["#1c5fd0", "#a81c33", "#8a6100", "#157a43", "#6a45c4", "#a44a0c"];
type Someone = Pick<FaceType, "name" | "avatar" | "handle" | "desk">;
export function Face({ face, size = 40, ring, className }: { face: Someone; size?: number; /** Around somebody with a status: bright until you have seen it. */ ring?: "new" | "seen"; className?: string }) {
  const tint = TINTS[[...face.name].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
  const face_ = (
    <span className="ph-face relative grid place-items-center overflow-hidden rounded-full font-bold text-white" style={{ width: size, height: size, background: tint, fontSize: size * 0.42 }}>
      {face.avatar ? <Image src={face.avatar} alt="" width={size * 2} height={size * 2} className="size-full object-cover object-top" /> : face.desk ? <DeskMark handle={face.handle} /> : face.name.slice(0, 1).toUpperCase()}
    </span>
  );
  return (
    <span className={cn("relative inline-block shrink-0", ring && "ph-ring", className)} data-ring={ring} aria-hidden>
      {face_}
    </span>
  );
}
/** Up to three of them, for a group without a picture of its own. */
export function Faces({ faces, picture, size = 48 }: { faces: Someone[]; picture?: Picture | null; size?: number }) {
  if (picture) return <Image src={picture.src} alt="" width={size * 2} height={size * 2} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size, objectPosition: `${picture.focalX * 100}% ${picture.focalY * 100}%` }} />;
  if (faces.length <= 1) return faces[0] ? <Face face={faces[0]} size={size} /> : <span className="shrink-0 rounded-full bg-muted" style={{ width: size, height: size }} />;
  const small = Math.round(size * (faces.length === 2 ? 0.66 : 0.56));
  const spots = faces.length === 2 ? ["top-0 left-0", "right-0 bottom-0"] : ["top-0 left-1/2 -translate-x-1/2", "bottom-0 left-0", "right-0 bottom-0"];
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }} aria-hidden>
      {faces.slice(0, 3).map((f, i) => (
        <Face key={f.handle} face={f} size={small} className={cn("absolute rounded-full ring-2 ring-background", spots[i])} />
      ))}
    </span>
  );
}
export const Tick = () => <BadgeCheck className="inline size-[1.05em] shrink-0 fill-primary align-[-0.15em] text-primary-foreground" aria-label="Verified" />;

// ---- Time

const DAY = 24 * 60 * 60_000;
/** "now", "5m", "3h", "2d", and after a week the day itself. */
export function ago(at: string, now: number) {
  const s = Math.max(0, (now - new Date(at).getTime()) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}d`;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
export function Ago({ at, className }: { at: string; className?: string }) {
  const now = useNow();
  return (
    <time dateTime={at} className={className} title={now ? new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : undefined}>
      {now ? ago(at, now) : ""}
    </time>
  );
}
export const hour = (at: string | number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export function dayOf(at: string, now: number) {
  const start = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const days = Math.round((start(now) - start(new Date(at).getTime())) / DAY);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : new Date(at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

// ---- Words

/** What somebody wrote. Handles and tags lead somewhere on the phone, addresses to the web. */
export function Said({ text, className }: { text: string; className?: string }) {
  const { go } = usePhone();
  return (
    <span className={cn("ph-said", className)}>
      {words(text).map((w, i) => {
        if (w.kind === "text") return <Fragment key={i}>{w.text}</Fragment>;
        const inside = w.kind === "mention" ? `/phone/pulse/${w.to}` : w.kind === "tag" ? `/phone/pulse/explore?q=${encodeURIComponent(`#${w.to}`)}` : ours(w.to);
        if (inside?.startsWith("/phone"))
          return (
            <a key={i} href={inside} onClick={(e) => (e.metaKey || e.ctrlKey ? undefined : (e.preventDefault(), e.stopPropagation(), go(inside)))}>
              {w.kind === "link" ? "A link to Pulse" : w.text}
            </a>
          );
        if (inside)
          return (
            <Link key={i} href={inside} onClick={(e) => e.stopPropagation()}>
              {w.text}
            </Link>
          );
        return (
          <a key={i} href={w.to} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={(e) => e.stopPropagation()}>
            {w.text}
          </a>
        );
      })}
    </span>
  );
}
/** The path of a link to this very site, or null. */
function ours(link: string) {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(link);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}

// ---- Screens

/** The top of a screen: where you are, and the way back. */
export function Bar({ title, sub, up, left, right, children, big }: { title?: ReactNode; sub?: ReactNode; up?: string; left?: ReactNode; right?: ReactNode; children?: ReactNode; big?: boolean }) {
  const { back } = usePhone();
  return (
    <header className="ph-bar relative z-10 shrink-0">
      <div className={cn("flex min-h-[3.25em] items-center gap-[0.35em] px-[0.75em]", !title && !left && !right && !up && "hidden")}>
        {up && (
          <button type="button" className="ph-tap -ml-[0.35em]" onClick={() => back(up)} aria-label="Back">
            <ArrowLeft className="size-[1.4em]" />
          </button>
        )}
        {left}
        <div className={cn("min-w-0", (title || !left) && "flex-1")}>
          {title && <h1 className={cn("truncate leading-tight", big ? "ph-head text-[1.65em]" : "text-[1.1em] font-bold [font-stretch:92%]")}>{title}</h1>}
          {sub && <p className="truncate text-[0.8em] leading-tight text-muted-foreground">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </header>
  );
}
/** How far down each screen was, for the way back to it. */
const scrolls = new Map<string, number>();
/** The part of a screen that moves. */
export function Body({ className, ref, onScroll, keep = true, ...props }: ComponentProps<"div"> & { /** Comes back to where somebody was in it. */ keep?: boolean }) {
  const { me, path, dir } = usePhone();
  const key = `${me.id} ${path}`;
  const own = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (keep && dir !== "in" && own.current) own.current.scrollTop = scrolls.get(key) ?? 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the screen comes in
  }, []);
  return (
    <div
      ref={(el) => {
        own.current = el;
        if (typeof ref === "function") return ref(el);
        if (ref) ref.current = el;
      }}
      className={cn("ph-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}
      onScroll={(e) => {
        if (keep) scrolls.set(key, e.currentTarget.scrollTop);
        onScroll?.(e);
      }}
      {...props}
    />
  );
}
export function Empty({ title, children, art }: { title: string; children?: ReactNode; art?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-[0.6em] px-[2em] py-[3.5em] text-center">
      {art}
      <p className="text-[1.05em] font-bold text-balance">{title}</p>
      {children && <div className="grid justify-items-center gap-[1em] text-[0.93em] text-pretty text-muted-foreground">{children}</div>}
    </div>
  );
}
export function Trouble({ text, again }: { text: string; again: () => void }) {
  return (
    <Empty title="That did not load">
      <p role="alert">{text}</p>
      <Pill onClick={again}>Try again</Pill>
    </Empty>
  );
}
/** Grey shapes where the words will be. */
export function Waiting({ rows = 5, tall }: { rows?: number; tall?: boolean }) {
  return (
    <div className="ph-waiting" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-[0.75em] px-[1em] py-[0.85em]">
          <span className="size-[2.7em] shrink-0 rounded-full" />
          <div className="grid flex-1 gap-[0.5em] pt-[0.25em]">
            <span className="h-[0.8em] w-2/5" />
            <span className="h-[0.8em]" style={{ width: `${92 - ((i * 17) % 40)}%` }} />
            {tall && i % 2 === 0 && <span className="h-[8em]" />}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Pill({ solid, quiet, bad, className, ...props }: ComponentProps<"button"> & { solid?: boolean; quiet?: boolean; bad?: boolean }) {
  return <button type="button" className={cn("ph-pill", className)} data-kind={solid ? "solid" : quiet ? "quiet" : bad ? "bad" : undefined} {...props} />;
}

/** Loads the next page when the end of a list comes into view. */
export function More({ on, load }: { on: boolean; load: () => Promise<unknown> }) {
  const spot = useRef<HTMLDivElement>(null);
  const { attempt } = usePhone();
  const busy = useRef(false);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => {
    if (!on || !spot.current) return;
    const watch = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || busy.current) return;
        busy.current = true;
        void attempt(() => latest.current()).finally(() => {
          busy.current = false;
          // Still in view after a short page: look once more.
          if (!spot.current) return;
          watch.unobserve(spot.current);
          watch.observe(spot.current);
        });
      },
      { rootMargin: "600px" },
    );
    watch.observe(spot.current);
    return () => watch.disconnect();
  }, [on, attempt]);
  return on ? (
    <div ref={spot}>
      <Waiting rows={1} />
    </div>
  ) : null;
}

// ---- Sheets that come up from the bottom

export function Sheet({ open, onClose, title, about, children, tall }: { open: boolean; onClose: () => void; title: string; about?: ReactNode; children?: ReactNode; tall?: boolean }) {
  const { box } = usePhone();
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal container={box}>
        <Dialog.Overlay className="ph-dim absolute inset-0 z-30" />
        <Dialog.Content className={cn("ph-sheet absolute inset-x-0 bottom-0 z-30 flex flex-col outline-none", tall ? "h-[88%]" : "max-h-[88%]")} aria-describedby={undefined} onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start gap-[0.75em] px-[1.1em] pt-[1.05em] pb-[0.65em]">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-[1.15em] leading-tight font-bold">{title}</Dialog.Title>
              {about && <div className="mt-[0.35em] text-[0.9em] text-pretty text-muted-foreground">{about}</div>}
            </div>
            <Dialog.Close className="ph-tap -mt-[0.35em] -mr-[0.45em]" aria-label="Close">
              <X className="size-[1.3em]" />
            </Dialog.Close>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-[max(1em,env(safe-area-inset-bottom))]">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export type Choice = { label: string; icon?: ReactNode; bad?: boolean; note?: string; do: () => void; hide?: boolean };
/** What can be done with something. The same list for a long press, a right click and the three dots. */
export function Choices({ choices, onDone }: { choices: Choice[]; onDone: () => void }) {
  return (
    <ul>
      {choices
        .filter((c) => !c.hide)
        .map((c) => (
          <li key={c.label}>
            <button
              type="button"
              className={cn("ph-row w-full text-left", c.bad && "text-destructive")}
              onClick={() => {
                onDone();
                c.do();
              }}
            >
              <span className="grid w-[1.6em] shrink-0 place-items-center [&_svg]:size-[1.3em]">{c.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{c.label}</span>
                {c.note && <span className="block text-[0.85em] text-muted-foreground">{c.note}</span>}
              </span>
            </button>
          </li>
        ))}
    </ul>
  );
}
export function Confirm({ open, onClose, title, about, yes, bad, act }: { open: boolean; onClose: () => void; title: string; about: ReactNode; yes: string; bad?: boolean; act: () => Promise<unknown> }) {
  const { attempt } = usePhone();
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={title} about={about}>
      <div className="flex gap-[0.6em] px-[1.1em] pt-[0.5em]">
        <Pill className="flex-1" onClick={onClose}>
          No
        </Pill>
        <Pill
          className="flex-1"
          solid={!bad}
          bad={bad}
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void attempt(act).finally(() => {
              setBusy(false);
              onClose();
            });
          }}
        >
          {yes}
        </Pill>
      </div>
    </Sheet>
  );
}
/** Says what is wrong with something, to the moderators. */
export function Report({ open, onClose, what, note, send }: { open: boolean; onClose: () => void; what: string; note: string; send: (reason: string) => Promise<unknown> }) {
  const { attempt, tell } = usePhone();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={`Report ${what}`} about={note}>
      <form
        className="grid gap-[0.75em] px-[1.1em]"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void attempt(() => send(reason)).then((ok) => {
            setBusy(false);
            if (!ok) return;
            setReason("");
            onClose();
            tell({ title: "Thank you", text: "A moderator will look at it." });
          });
        }}
      >
        <textarea className="ph-field min-h-[6em]" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={LIMITS.reason} aria-label="What is wrong with it" placeholder="What is wrong with it?" />
        <Pill type="submit" solid disabled={busy || reason.trim().length < 5}>
          Send the report
        </Pill>
      </form>
    </Sheet>
  );
}

/** Holding a finger on something, or the right mouse button. */
export function useHold(open: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const from = useRef([0, 0]);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  // The finger is still on the screen, and lifting it must not press whatever has come up under it.
  const fire = () => {
    const hush = (e: Event) => (e.preventDefault(), e.stopPropagation());
    addEventListener("click", hush, { capture: true, once: true });
    addEventListener("pointerdown", () => removeEventListener("click", hush, true), { capture: true, once: true });
    open();
  };
  return {
    onPointerDown: (e: Point) => {
      if (e.pointerType === "mouse") return;
      from.current = [e.clientX, e.clientY];
      stop();
      timer.current = setTimeout(fire, 450);
    },
    onPointerMove: (e: Point) => Math.hypot(e.clientX - from.current[0], e.clientY - from.current[1]) > 8 && stop(),
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu: (e: React.MouseEvent) => {
      if ((e.target as Element).closest("a")) return;
      e.preventDefault();
      stop();
      open();
    },
  };
}

// ---- Pictures

/** One picture, cut to fit where it is, around the spot that matters in it. */
export function Shot({ picture, sizes = "420px", className, bare }: { picture: Picture; sizes?: string; className?: string; /** Without the mark that says it is a video. */ bare?: boolean }) {
  const image = <Image src={picture.src} alt={picture.alt} width={picture.width} height={picture.height} sizes={sizes} placeholder={picture.blur.startsWith("data:image") ? "blur" : "empty"} blurDataURL={picture.blur} className={cn("size-full object-cover", className)} style={{ objectPosition: `${picture.focalX * 100}% ${picture.focalY * 100}%` }} />;
  if (!picture.video || bare) return image;
  return (
    <span className="relative block size-full">
      {image}
      <span className="ph-moves" aria-hidden>
        <Play />
      </span>
    </span>
  );
}
/** The whole picture, over everything else. */
export function Lightbox({ pictures, at, onClose, onMove, foot }: { pictures: Picture[]; at: number | null; onClose: () => void; onMove: (at: number) => void; foot?: ReactNode }) {
  const { box } = usePhone();
  const picture = at === null ? null : pictures[at];
  const start = useRef<number | null>(null);
  const step = (by: number) => at !== null && pictures[at + by] && onMove(at + by);
  return (
    <Dialog.Root open={picture !== null && picture !== undefined} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal container={box}>
        <Dialog.Content
          className="ph-show absolute inset-0 z-40 flex flex-col bg-black text-white outline-none"
          aria-describedby={undefined}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => (e.key === "ArrowRight" ? step(1) : e.key === "ArrowLeft" ? step(-1) : undefined)}
        >
          <Dialog.Title className="sr-only">{picture?.alt || (picture?.video ? "Video" : "Picture")}</Dialog.Title>
          <Dialog.Close className="ph-tap absolute top-[0.75em] right-[0.75em] z-10 bg-black/60" aria-label="Close">
            <X className="size-[1.4em]" />
          </Dialog.Close>
          <div
            className={cn("relative min-h-0 flex-1", !picture?.video && "touch-none")}
            onPointerDown={(e) => void (start.current = e.clientX)}
            onPointerUp={(e) => {
              // A video has buttons of its own.
              if ((e.target as Element).closest("[data-film]")) return;
              const moved = e.clientX - (start.current ?? e.clientX);
              if (Math.abs(moved) > 40) step(moved < 0 ? 1 : -1);
              else if (pictures.length > 1) step(e.clientX - e.currentTarget.getBoundingClientRect().left > e.currentTarget.clientWidth / 2 ? 1 : -1);
            }}
          >
            {picture?.video && (
              <div key={picture.id} className="grid size-full place-items-center">
                <div className="w-full" data-film>
                  <Film picture={picture} whole />
                </div>
              </div>
            )}
            {picture && !picture.video && <Image key={picture.id} src={picture.src} alt={picture.alt} fill sizes="(min-width: 640px) 420px, 100vw" className="object-contain" draggable={false} />}
          </div>
          {(pictures.length > 1 || foot || picture?.alt) && (
            <div className="grid gap-[0.5em] px-[1.1em] py-[1em] text-[0.93em]">
              {pictures.length > 1 && <p className="num text-white/70">{`${(at ?? 0) + 1} of ${pictures.length}`}</p>}
              {foot ?? (picture?.alt && <p>{picture.alt}</p>)}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Lets somebody choose a picture and sends it off at once. */
export function useUpload(slot: "PHOTO" | "PHONE_WALLPAPER" = "PHOTO") {
  const { call, attempt } = usePhone();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const send = (file: File) => {
    const form = new FormData();
    form.set("file", file);
    form.set("slot", slot);
    return call<{ image: Picture } & Record<string, unknown>>("images", { form });
  };
  const pick = (label: string, onDone: (r: { image: Picture } & Record<string, unknown>) => void, most = 1) => (
    <input
      ref={input}
      type="file"
      accept={IMAGE_TYPES}
      multiple={most > 1}
      className="sr-only"
      tabIndex={-1}
      aria-label={label}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])].slice(0, most);
        e.target.value = "";
        for (const file of files) {
          setBusy((n) => n + 1);
          void attempt(() => send(file))
            .then((r) => r && onDone(r))
            .finally(() => setBusy((n) => n - 1));
        }
      }}
    />
  );
  return { open: () => input.current?.click(), busy: busy > 0, count: busy, pick };
}
export const PictureButton = ({ onClick, busy, label = "Add a picture", disabled }: { onClick: () => void; busy: boolean; label?: string; disabled?: boolean }) => (
  <button type="button" className="ph-tap text-(--p-link)" onClick={onClick} disabled={busy || disabled} aria-label={busy ? "Uploading" : label}>
    <ImagePlus className={cn("size-[1.4em]", busy && "animate-pulse")} />
  </button>
);

/** How many letters are left, once it starts to matter. */
export function Left({ used, most }: { used: number; most: number }) {
  const left = most - used;
  if (left > most * 0.25) return null;
  return (
    <span className={cn("num text-[0.85em] font-semibold", left < 0 ? "text-destructive" : "text-muted-foreground")} role="status">
      {left}
      <span className="sr-only"> letters left</span>
    </span>
  );
}

/** A box that grows with what is written in it. */
export function Grow({ value, max = 9, className, ...props }: Omit<ComponentProps<"textarea">, "value"> & { value: string; max?: number }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, Number.parseFloat(getComputedStyle(el).lineHeight) * max + 20)}px`;
  }, [value, max]);
  return <textarea ref={box} rows={1} value={value} className={cn("ph-field resize-none", className)} {...props} />;
}
