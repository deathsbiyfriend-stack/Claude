"use client";
import { Eye, Heart, Plus, Trash2, X } from "lucide-react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import type { StatusReel, StatusView } from "@/lib/phone/view";
import { LIMITS } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Ago, Confirm, Face, Left, PictureButton, Pill, Said, Sheet, useUpload } from "../bits";
import { usePhone } from "../use-phone";
import { Held, Who } from "./post";

const SECONDS = 5;

/** The row of faces at the top of Pulse. A bright ring is something new. */
export function Strip({ reels }: { reels: StatusReel[] }) {
  const { me } = usePhone();
  const [open, setOpen] = useState<number | null>(null);
  const [write, setWrite] = useState(false);
  const own = reels.findIndex((r) => r.mine);
  return (
    <>
      <ul className="ph-strip" aria-label="Statuses">
        <li>
          <button type="button" className="ph-story" onClick={() => (own >= 0 ? setOpen(own) : setWrite(true))} aria-label={own >= 0 ? "Your status" : "Add a status"}>
            <Face face={me} size={56} ring={own >= 0 ? "seen" : undefined} />
            <span>Yours</span>
          </button>
          <button type="button" className="ph-plus" onClick={() => setWrite(true)} aria-label="Add a status">
            <Plus className="size-[1em]" strokeWidth={3.5} />
          </button>
        </li>
        {reels.map((r, i) =>
          r.mine ? null : (
            <li key={r.face.id}>
              <button type="button" className="ph-story" onClick={() => setOpen(i)} aria-label={`${r.face.name}'s status${r.statuses.some((s) => !s.seen) ? ", new" : ""}`}>
                <Face face={r.face} size={56} ring={r.statuses.some((s) => !s.seen) ? "new" : "seen"} />
                <span>{r.face.name}</span>
              </button>
            </li>
          ),
        )}
      </ul>
      <Viewer reels={reels} at={open} onClose={() => setOpen(null)} />
      <WriteStatus open={write} onClose={() => setWrite(false)} />
    </>
  );
}

export function WriteStatus({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { call, attempt, store, tell } = usePhone();
  const [text, setText] = useState("");
  const [image, setImage] = useState<{ id: string; src: string; width: number; height: number } | null>(null);
  const [friends, setFriends] = useState(false);
  const [busy, setBusy] = useState(false);
  const upload = useUpload();
  return (
    <Sheet open={open} onClose={onClose} title="A status" about="It is gone again in 24 hours.">
      <form
        className="grid gap-[0.8em] px-[1.1em]"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void attempt(() => call<{ status: StatusView }>("pulse/statuses", { method: "POST", json: { content: text, image: image && { id: image.id }, visibility: friends ? "FRIENDS" : "PUBLIC" } })).then((r) => {
            setBusy(false);
            if (!r) return;
            setText("");
            setImage(null);
            store.stale("pulse/feed");
            store.stale("pulse/accounts");
            onClose();
            tell({ title: "Your status is up", text: r.status.status === "PENDING" ? "Others see it once a moderator has read it." : "It stays for a day." });
          });
        }}
      >
        <textarea className="ph-field min-h-[5.5em]" value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.status} aria-label="Your status" placeholder="What are they up to right now?" />
        {image && (
          <div className="relative justify-self-start">
            <Image src={image.src} alt="" width={image.width} height={image.height} className="max-h-[11em] w-auto rounded-md" />
            <button type="button" className="ph-tap absolute top-1 right-1 bg-black/70 text-white" onClick={() => setImage(null)} aria-label="Take the picture off">
              <X className="size-[1.1em]" />
            </button>
          </div>
        )}
        <div className="flex items-center gap-[0.4em]">
          {upload.pick("Picture for your status", (r) => setImage(r.image))}
          <PictureButton onClick={upload.open} busy={upload.busy} />
          <label className="ph-check">
            <input type="checkbox" checked={friends} onChange={(e) => setFriends(e.target.checked)} /> Friends only
          </label>
          <span className="flex-1" />
          <Left used={text.length} most={LIMITS.status} />
          <Pill type="submit" solid disabled={busy || upload.busy || (!text.trim() && !image)}>
            Post it
          </Pill>
        </div>
      </form>
    </Sheet>
  );
}

/** One person's statuses after another. Each stays for five seconds, unless somebody holds a finger on it, or has asked for less movement. */
export function Viewer({ reels, at, onClose }: { reels: StatusReel[]; at: number | null; onClose: () => void }) {
  const { box } = usePhone();
  return (
    <Dialog.Root open={at !== null} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal container={box}>
        <Dialog.Content className="ph-show absolute inset-0 z-40 outline-none" aria-describedby={undefined}>{at !== null && <Playing reels={reels} from={at} onClose={onClose} />}</Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Playing({ reels: given, from, onClose }: { reels: StatusReel[]; from: number; onClose: () => void }) {
  const { call, attempt, store, calm } = usePhone();
  // The list as it was when it was opened: seeing one changes the order behind it.
  const [reels, setReels] = useState(given);
  const start = (r: StatusReel) => Math.max(0, r.statuses.findIndex((s) => !s.seen));
  const [spot, setSpot] = useState({ reel: from, item: start(given[from]) });
  const [held, setHeld] = useState(false);
  const [who, setWho] = useState(false);
  const [remove, setRemove] = useState(false);
  const [seen, setSeen] = useState<Record<string, StatusView>>({});
  const touched = useRef(false);
  const pressed = useRef(0);
  const reel = reels[spot.reel];
  const status = reel?.statuses[spot.item];
  const fresh = (status && seen[status.id]) ?? status;

  const id = status?.id;
  useEffect(() => {
    if (!id) return;
    touched.current = true;
    void call<{ status: StatusView }>(`pulse/statuses/${id}`).then((r) => setSeen((all) => ({ ...all, [id]: r.status })), () => undefined);
  }, [id, call]);
  // The rings on the page behind it follow once this is closed.
  useEffect(
    () => () => {
      if (touched.current) store.stale("pulse/feed");
    },
    [store],
  );

  const step = (by: 1 | -1) => {
    const item = spot.item + by;
    if (reel.statuses[item]) return setSpot({ ...spot, item });
    const next = spot.reel + by;
    if (reels[next]) return setSpot({ reel: next, item: by > 0 ? start(reels[next]) : reels[next].statuses.length - 1 });
    if (by > 0) onClose();
  };
  if (!reel || !status) return <Dialog.Title className="sr-only">Statuses</Dialog.Title>;
  const paused = held || who || remove;
  const like = () => {
    const on = !fresh.liked;
    setSeen((all) => ({ ...all, [status.id]: { ...fresh, liked: on } }));
    void attempt(() => call(`pulse/statuses/${status.id}/like`, { method: "POST", json: { on } })).then((ok) => !ok && setSeen((all) => ({ ...all, [status.id]: { ...fresh, liked: !on } })));
  };

  return (
    <div
      className="ph-viewer"
      data-picture={status.image ? "" : undefined}
      onKeyDown={(e) => (e.key === "ArrowRight" ? step(1) : e.key === "ArrowLeft" ? step(-1) : e.key === " " && e.target === e.currentTarget && setHeld((h) => !h))}
    >
      <Dialog.Title className="sr-only">{`${reel.face.name}'s status, ${spot.item + 1} of ${reel.statuses.length}`}</Dialog.Title>
      {status.image && <Image key={status.image.id} src={status.image.src} alt={status.image.alt} fill sizes="(min-width: 640px) 420px, 100vw" className="object-contain" draggable={false} />}
      {status.text && (
        <p className={cn("ph-said-big", status.image && "ph-caption")}>
          <Said text={status.text} />
        </p>
      )}
      {/* Left goes back, right goes on, and holding stops the clock. */}
      <div
        className="absolute inset-0"
        data-testid="status-stage"
        onPointerDown={() => {
          pressed.current = Date.now();
          setHeld(true);
        }}
        onPointerUp={(e) => {
          setHeld(false);
          const { left, width } = e.currentTarget.getBoundingClientRect();
          if (Date.now() - pressed.current < 280) step(e.clientX - left < width * 0.32 ? -1 : 1);
        }}
        onPointerCancel={() => setHeld(false)}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 grid gap-[0.7em] px-[0.8em] pt-[0.7em] pb-[2em] [&>*]:pointer-events-auto" data-top>
        <div className="flex gap-[0.3em]" aria-hidden>
          {reel.statuses.map((s, i) => (
            <span key={s.id} className="ph-bar-line">
              {i < spot.item || (i === spot.item && calm) ? <i style={{ width: "100%" }} /> : i === spot.item ? <i key={`${spot.reel}-${i}`} className="ph-fill" style={{ animationDuration: `${SECONDS}s`, animationPlayState: paused ? "paused" : "running" }} onAnimationEnd={() => step(1)} /> : null}
            </span>
          ))}
        </div>
        <div className="flex items-center">
          <div className="min-w-0 flex-1" onClick={onClose}>
            <Who face={reel.face} size={36} />
          </div>
          <Ago at={status.at} className="px-[0.5em] text-[0.88em]" />
          <Dialog.Close className="ph-tap" aria-label="Close">
            <X className="size-[1.4em]" />
          </Dialog.Close>
        </div>
        <Held status={status.status} comment={status.comment} what="status" />
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-[0.5em] px-[0.8em] pb-[1em]">
        {fresh.seenBy ? (
          <>
            <button type="button" className="ph-pill" onClick={() => setWho(true)}>
              <Eye className="size-[1.15em]" /> Seen by {fresh.seenBy.length}
            </button>
            <span className="flex-1" />
            <button type="button" className="ph-tap" onClick={() => setRemove(true)} aria-label="Delete this status">
              <Trash2 className="size-[1.3em]" />
            </button>
          </>
        ) : (
          <>
            <span className="flex-1" />
            <button type="button" className="ph-tap" data-on={fresh.liked || undefined} aria-pressed={fresh.liked} onClick={like} aria-label={fresh.liked ? "Take back your like" : "Like this status"}>
              <Heart className={cn("size-[1.7em]", fresh.liked && "fill-current text-destructive")} />
            </button>
          </>
        )}
      </div>
      <Sheet open={who} onClose={() => setWho(false)} title={`Seen by ${fresh.seenBy?.length ?? 0}`}>
        {fresh.seenBy?.length ? (
          <ul>
            {fresh.seenBy.map((v) => (
              <li key={v.face.id} className="flex items-center gap-[0.5em] px-[1.1em] py-[0.5em]">
                <div className="min-w-0 flex-1" onClick={onClose}>
                  <Who face={v.face} size={36} />
                </div>
                {v.liked && <Heart className="size-[1.2em] fill-current text-destructive" aria-label="Liked it" />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-[1.1em] text-muted-foreground">Nobody has looked yet.</p>
        )}
      </Sheet>
      <Confirm
        open={remove}
        onClose={() => setRemove(false)}
        title="Delete this status?"
        about="It would be gone by tomorrow anyway."
        yes="Delete it"
        bad
        act={async () => {
          await call(`pulse/statuses/${status.id}`, { method: "DELETE" });
          store.stale("pulse/feed");
          const rest = reel.statuses.filter((s) => s.id !== status.id);
          if (rest.length === 0) return onClose();
          setReels((all) => all.map((r) => (r === reel ? { ...r, statuses: rest } : r)));
          setSpot((s) => ({ ...s, item: Math.min(s.item, rest.length - 1) }));
        }}
      />
    </div>
  );
}
