"use client";
import { Eye, Flag, Heart, Palette, Play, Plus, SendHorizontal, Trash2, Volume2, VolumeX, X } from "lucide-react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { groundOf, GROUND_KEYS, STORY_FONTS, storyFont } from "@/lib/phone/grounds";
import type { Picture, StatusReel, StatusView, StoryLook } from "@/lib/phone/view";
import { LIMITS, REACTIONS } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Ago, Confirm, Face, Left, PictureButton, Pill, Report, Said, Sheet, Shot, useUpload } from "../bits";
import { AddVideo, Film, StoryFilm, VideoButton } from "../film";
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
      <ul className="ph-strip" aria-label="Stories">
        <li>
          <button type="button" className="ph-story" onClick={() => (own >= 0 ? setOpen(own) : setWrite(true))} aria-label={own >= 0 ? "Your story" : "Add a story"}>
            <Face face={me} size={56} ring={own >= 0 ? "seen" : undefined} />
            <span>Yours</span>
          </button>
          <button type="button" className="ph-plus" onClick={() => setWrite(true)} aria-label="Add a story">
            <Plus className="size-[1em]" strokeWidth={3.5} />
          </button>
        </li>
        {reels.map((r, i) =>
          r.mine ? null : (
            <li key={r.face.id}>
              <button type="button" className="ph-story" onClick={() => setOpen(i)} aria-label={`${r.face.name}'s story${r.statuses.some((s) => !s.seen) ? ", new" : ""}`}>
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

/** What is behind a story, as something CSS understands. Without one it follows the phone it is seen on. */
const groundStyle = (key: string | null): CSSProperties | undefined => {
  const g = groundOf(key);
  return g ? ({ "--g-a": g.from, "--g-b": g.to, "--g-ink": g.ink } as CSSProperties) : undefined;
};
const fontStyle = (key: string | null, size = 1.5): CSSProperties => {
  const f = storyFont(key);
  return { fontFamily: f.css, fontSize: `${size * (f.scale ?? 1)}em`, fontWeight: "bold" in f && f.bold ? 700 : 400 };
};

/** A story, drawn small: in the editor, and above an answer to it in a chat. */
export function StoryCard({ story, className }: { story: StoryLook & { text: string; image: Picture | null }; className?: string }) {
  return (
    <span className={cn("ph-ground", className)} style={groundStyle(story.ground)} data-picture={story.image ? "" : undefined}>
      {story.image && <Shot picture={story.image} sizes="120px" />}
      {story.text && (
        <span className="ph-ground-words" style={fontStyle(story.font, 0.72)}>
          {story.text}
        </span>
      )}
    </span>
  );
}

export function WriteStatus({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { call, attempt, store, tell } = usePhone();
  const [text, setText] = useState("");
  const [image, setImage] = useState<Picture | null>(null);
  const [ground, setGround] = useState<string | null>(null);
  const [own, setOwn] = useState("#7b2fd0");
  const [font, setFont] = useState<string>("clean");
  const [friends, setFriends] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filming, setFilming] = useState(false);
  const upload = useUpload();
  const grounds = GROUND_KEYS.map((key) => ({ key, name: groundOf(key)!.name }));
  return (
    <Sheet open={open} onClose={onClose} title="Your story" about="It is gone again in 24 hours.">
      <form
        className="grid gap-[0.8em] px-[1.1em]"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void attempt(() => call<{ status: StatusView }>("pulse/statuses", { method: "POST", json: { content: text, image: image && { id: image.id }, visibility: friends ? "FRIENDS" : "PUBLIC", ground, font } })).then((r) => {
            setBusy(false);
            if (!r) return;
            setText("");
            setImage(null);
            store.stale("pulse/feed");
            store.stale("pulse/accounts");
            onClose();
            tell({ title: "Your story is up", text: r.status.status === "PENDING" ? "Others see it once a moderator has read it." : "It stays for a day." });
          });
        }}
      >
        <div className="ph-canvas" style={groundStyle(ground)} data-picture={image ? "" : undefined}>
          {image && (
            <span className="relative block min-h-0 flex-1">
              {image.video ? <Film key={image.id} picture={image} /> : <Image src={image.src} alt="" width={image.width} height={image.height} className="mx-auto max-h-[12em] w-auto rounded-md" />}
              <button type="button" className="ph-tap absolute top-1 right-1 bg-black/70 text-white" onClick={() => setImage(null)} aria-label={image.video ? "Take the video off" : "Take the picture off"}>
                <X className="size-[1.1em]" />
              </button>
            </span>
          )}
          <textarea style={fontStyle(font, image ? 1.1 : 1.35)} value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.status} rows={image ? 2 : Math.min(7, Math.max(3, text.split("\n").length + Math.floor(text.length / 24)))} aria-label="Your story" placeholder="What are they up to right now?" />
        </div>
        <fieldset>
          <legend className="sr-only">Colour</legend>
          <div className="ph-swatches">
            <Swatch label="The colours of the phone it is seen on" on={ground === null} pick={() => setGround(null)} />
            <label className="ph-swatch" data-on={ground === own || undefined} style={groundStyle(own)} title="A colour of your own">
              <input type="color" value={own} onChange={(e) => (setOwn(e.target.value.toLowerCase()), setGround(e.target.value.toLowerCase()))} onClick={() => setGround(own)} aria-label="A colour of your own" />
              <Palette className="size-[1.05em]" aria-hidden />
            </label>
            {grounds.map((g) => (
              <Swatch key={g.key} label={g.name} ground={g.key} on={ground === g.key} pick={() => setGround(g.key)} />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="sr-only">Lettering</legend>
          <div className="ph-swatches">
            {STORY_FONTS.map((key) => (
              <button key={key} type="button" className="ph-letter" style={{ ...fontStyle(key, 1.05) }} aria-pressed={font === key} onClick={() => setFont(key)}>
                {storyFont(key).name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-[0.3em]">
          {upload.pick("Picture for your story", (r) => setImage(r.image))}
          <PictureButton onClick={upload.open} busy={upload.busy} />
          <VideoButton onClick={() => setFilming(true)} disabled={upload.busy} />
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
      <AddVideo open={filming} onClose={() => setFilming(false)} onDone={setImage} story />
    </Sheet>
  );
}
const Swatch = ({ label, ground = null, on, pick }: { label: string; ground?: string | null; on: boolean; pick: () => void }) => <button type="button" className="ph-swatch" style={groundStyle(ground)} data-on={on || undefined} aria-pressed={on} aria-label={label} title={label} onClick={pick} />;

/** One person's stories after another. Each stays for five seconds, or for as long as its video runs, unless somebody holds a finger on it, or has asked for less movement. */
export function Viewer({ reels, at, first, onClose }: { reels: StatusReel[]; at: number | null; /** The story to begin with, when it is not the first new one. */ first?: string; onClose: () => void }) {
  const { box } = usePhone();
  return (
    <Dialog.Root open={at !== null} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal container={box}>
        <Dialog.Content
          className="ph-show absolute inset-0 z-40 outline-none"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            // The first button would be the one that reports it.
            e.preventDefault();
            (e.currentTarget as HTMLElement).querySelector<HTMLElement>(".ph-viewer")?.focus();
          }}
        >{at !== null && <Playing reels={reels} from={at} first={first} onClose={onClose} />}</Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Somebody who turned the sound of one off does not want to hear the next one either. */
let hushed = false;

function Playing({ reels: given, from, first, onClose }: { reels: StatusReel[]; from: number; first?: string; onClose: () => void }) {
  const { call, attempt, store, calm, tell } = usePhone();
  // The list as it was when it was opened: seeing one changes the order behind it.
  const [reels, setReels] = useState(given);
  const start = (r: StatusReel) => Math.max(0, r.statuses.findIndex((s) => !s.seen));
  const [spot, setSpot] = useState(() => ({ reel: from, item: Math.max(given[from].statuses.findIndex((s) => s.id === first), first ? 0 : start(given[from])) }));
  const [held, setHeld] = useState(false);
  const [who, setWho] = useState(false);
  const [remove, setRemove] = useState(false);
  const [report, setReport] = useState(false);
  const [words, setWords] = useState("");
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(hushed);
  /** With less movement asked for, a video waits until somebody starts it. */
  const [run, setRun] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const line = useRef<HTMLElement>(null);
  const answer = useRef<HTMLInputElement>(null);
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
    setWords("");
    setWriting(false);
    const item = spot.item + by;
    if (reel.statuses[item]) return setSpot({ ...spot, item });
    const next = spot.reel + by;
    if (reels[next]) return setSpot({ reel: next, item: by > 0 ? start(reels[next]) : reels[next].statuses.length - 1 });
    if (by > 0) onClose();
  };
  if (!reel || !status) return <Dialog.Title className="sr-only">Stories</Dialog.Title>;
  const film = status.image?.video?.src && broken !== status.id ? status.image : null;
  const waits = film !== null && calm && run !== status.id;
  const paused = held || who || remove || report || writing || busy || waits;
  const send = (content: string) => {
    if (!content.trim()) return;
    setBusy(true);
    void attempt(() => call(`pulse/statuses/${status.id}/answer`, { method: "POST", json: { content } })).then((ok) => {
      setBusy(false);
      if (!ok) return;
      setWords("");
      setWriting(false);
      answer.current?.blur();
      store.stale("messages/threads");
      tell({ title: `Sent to ${reel.face.name}`, text: "You can go on in Messages.", face: reel.face, href: "/phone/messages" });
    });
  };
  const like = () => {
    const on = !fresh.liked;
    setSeen((all) => ({ ...all, [status.id]: { ...fresh, liked: on } }));
    void attempt(() => call(`pulse/statuses/${status.id}/like`, { method: "POST", json: { on } })).then((ok) => !ok && setSeen((all) => ({ ...all, [status.id]: { ...fresh, liked: !on } })));
  };

  return (
    <div
      tabIndex={-1}
      className="ph-viewer outline-none"
      data-picture={status.image ? "" : undefined}
      data-ground={status.ground ? "" : undefined}
      style={groundStyle(status.ground)}
      onKeyDown={(e) => ((e.target as Element).closest("input, textarea, [role=dialog] [role=dialog]") ? undefined : e.key === "ArrowRight" ? step(1) : e.key === "ArrowLeft" ? step(-1) : e.key === " " && e.target === e.currentTarget && setHeld((h) => !h))}
    >
      <Dialog.Title className="sr-only">{`${reel.face.name}'s story, ${spot.item + 1} of ${reel.statuses.length}`}</Dialog.Title>
      {film && (
        <StoryFilm
          key={status.id}
          picture={film}
          paused={paused}
          muted={muted}
          onMuted={() => setMuted(true)}
          onTime={(share) => line.current && (line.current.style.width = `${share * 100}%`)}
          onEnd={() => (calm ? setRun(null) : step(1))}
          onBroken={() => setBroken(status.id)}
        />
      )}
      {status.image && !film && <Image key={status.image.id} src={status.image.src} alt={status.image.alt} fill sizes="(min-width: 640px) 420px, 100vw" className="object-contain" draggable={false} />}
      {status.text && (
        <p className={cn("ph-said-big", status.image && "ph-caption")} style={fontStyle(status.font, status.image ? 1.1 : 1.5)}>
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
      {waits && (
        <button type="button" className="ph-play" onClick={() => setRun(status.id)} aria-label="Play the video">
          <Play />
        </button>
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 grid gap-[0.7em] px-[0.8em] pt-[0.7em] pb-[2em] [&>*]:pointer-events-auto" data-top>
        <div className="flex gap-[0.3em]" aria-hidden>
          {reel.statuses.map((s, i) => (
            <span key={s.id} className="ph-bar-line">
              {i < spot.item || (i === spot.item && calm && !film) ? <i style={{ width: "100%" }} /> : i === spot.item && film ? <i key={s.id} ref={line} style={{ width: 0 }} /> : i === spot.item ? <i key={`${spot.reel}-${i}`} className="ph-fill" style={{ animationDuration: `${SECONDS}s`, animationPlayState: paused ? "paused" : "running" }} onAnimationEnd={() => step(1)} /> : null}
            </span>
          ))}
        </div>
        <div className="flex items-center">
          <div className="min-w-0 flex-1" onClick={onClose}>
            <Who face={reel.face} size={36} />
          </div>
          <Ago at={status.at} className="px-[0.5em] text-[0.88em]" />
          {film && (
            <button type="button" className="ph-tap" onClick={() => setMuted((m) => (hushed = !m))} aria-pressed={!muted} aria-label={muted ? "Turn the sound on" : "Turn the sound off"}>
              {muted ? <VolumeX className="size-[1.3em]" /> : <Volume2 className="size-[1.3em]" />}
            </button>
          )}
          {!reel.mine && (
            <button type="button" className="ph-tap" onClick={() => setReport(true)} aria-label="Report this story">
              <Flag className="size-[1.15em]" />
            </button>
          )}
          <Dialog.Close className="ph-tap" aria-label="Close">
            <X className="size-[1.4em]" />
          </Dialog.Close>
        </div>
        <Held status={status.status} comment={status.comment} what="story" />
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-[0.5em] px-[0.8em] pb-[1em]">
        {fresh.seenBy ? (
          <>
            <button type="button" className="ph-pill" onClick={() => setWho(true)}>
              <Eye className="size-[1.15em]" /> Seen by {fresh.seenBy.length}
            </button>
            <span className="flex-1" />
            <button type="button" className="ph-tap" onClick={() => setRemove(true)} aria-label="Delete this story">
              <Trash2 className="size-[1.3em]" />
            </button>
          </>
        ) : (
          <>
            <form
              className="relative min-w-0 flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                send(words);
              }}
              onFocus={() => setWriting(true)}
              onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && !words.trim() && setWriting(false)}
            >
              {writing && (
                <div className="ph-quick" role="group" aria-label="Reply with one of these">
                  {REACTIONS.map((r) => (
                    <button key={r} type="button" disabled={busy} onClick={() => send(r)} aria-label={`Reply with ${r}`}>
                      {r}
                    </button>
                  ))}
                </div>
              )}
              <input ref={answer} className="ph-answer-box" value={words} maxLength={LIMITS.post} disabled={busy} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setWords(""), e.currentTarget.blur())} aria-label={`Reply to ${reel.face.name}`} placeholder={`Reply to ${reel.face.name}`} enterKeyHint="send" autoComplete="off" />
              {words.trim() && (
                <button type="submit" className="ph-tap absolute inset-y-0 right-0" disabled={busy} aria-label="Send your reply">
                  <SendHorizontal className="size-[1.25em]" />
                </button>
              )}
            </form>
            <button type="button" className="ph-tap" data-on={fresh.liked || undefined} aria-pressed={fresh.liked} onClick={like} aria-label={fresh.liked ? "Take back your like" : "Like this story"}>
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
      <Report open={report} onClose={() => setReport(false)} what="this story" note="It goes to the moderators with a copy of the story. Whoever posted it is not told that it was you." send={(reason) => call(`pulse/statuses/${status.id}/report`, { method: "POST", json: { reason } })} />
      <Confirm
        open={remove}
        onClose={() => setRemove(false)}
        title="Delete this story?"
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
