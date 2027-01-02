"use client";
import { BookOpen, ChartBarDecreasing, Crosshair, Globe, Lock, Paperclip, Plus, Trash2, Waypoints, X } from "lucide-react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Picture, PostView } from "@/lib/phone/view";
import { LIMITS, POLL } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Bar, Body, Empty, Face, Pill, PictureButton, Sheet, Shot, useUpload, Waiting } from "../bits";
import { AddVideo, Film, VideoButton } from "../film";
import { useData, usePhone } from "../use-phone";

type Attach = { kind: "thread" | "event"; id: string; title: string };
type Draft = { text: string; images: Picture[]; friends: boolean; poll: { options: string[]; days: number } | null; attach: Attach | null };
const EMPTY: Draft = { text: "", images: [], friends: false, poll: null, attach: null };
/** What each character was writing, for when somebody looks something up halfway. */
const drafts = new Map<string, Draft>();
type Attachable = { threads: { id: string; title: string }[]; events: { id: string; title: string; era: string }[] };

export function Compose() {
  const { me, call, attempt, store, go, tell } = usePhone();
  const [draft, setDraft] = useState<Draft>(() => drafts.get(me.id) ?? EMPTY);
  const change = (patch: Partial<Draft>) =>
    setDraft((d) => {
      const next = { ...d, ...patch };
      drafts.set(me.id, next);
      return next;
    });
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [filming, setFilming] = useState(false);
  const upload = useUpload();

  // "Share on Pulse" on the forum comes here with what it is about.
  const asked = useSearchParams();
  const [thread, event] = [asked.get("thread"), asked.get("event")];
  const wanted = useData<Attachable>(thread ? `attachable?thread=${thread}` : event ? `attachable?event=${event}` : null, 60_000).data;
  const found = wanted && (wanted.threads[0] ? ({ kind: "thread", ...wanted.threads[0] } as const) : wanted.events[0] ? ({ kind: "event", id: wanted.events[0].id, title: wanted.events[0].title } as const) : null);
  const foundId = found?.id;
  useEffect(() => {
    if (!found) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- filled in once, from the address, which is then done with
    change({ attach: found });
    go("/phone/pulse/compose", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when what was asked for is found
  }, [foundId]);

  const { text, images, friends, poll, attach } = draft;
  const left = LIMITS.post - text.length;
  const something = text.trim() || images.length > 0 || poll || attach;
  const answers = poll?.options.map((o) => o.trim()).filter(Boolean) ?? [];
  const ready = something && left >= 0 && (!poll || (answers.length >= POLL.minOptions && answers.length === poll.options.length));
  const post = () => {
    setBusy(true);
    void attempt(() =>
      call<{ post: PostView }>("pulse/posts", {
        method: "POST",
        json: { content: text, images: images.map((i) => ({ id: i.id, focalX: i.focalX, focalY: i.focalY, alt: i.alt })), visibility: friends ? "FRIENDS" : "PUBLIC", poll: poll && { options: answers, days: poll.days }, threadId: attach?.kind === "thread" ? attach.id : null, timelineEventId: attach?.kind === "event" ? attach.id : null },
      }),
    ).then((r) => {
      setBusy(false);
      if (!r) return;
      drafts.delete(me.id);
      setDraft(EMPTY);
      store.stale("pulse/feed");
      store.stale("pulse/accounts");
      store.stale("photos");
      store.stale("home");
      go("/phone/pulse", { replace: true });
      if (r.post.status === "PENDING") tell({ title: "A moderator reads it first", text: "Until then only you can see it, on your profile." });
    });
  };
  const film = images.find((i) => i.video);
  const picture = images.find((i) => i.id === edit);
  const touch = (id: string, patch: Partial<Picture>) => change({ images: images.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  return (
    <>
      <Bar
        title="New post"
        up="/phone/pulse"
        right={
          <Pill solid disabled={!ready || busy || upload.busy} onClick={post}>
            {busy ? "Posting" : "Post"}
          </Pill>
        }
      />
      <Body className="flex flex-col">
        <div className="flex flex-1 gap-[0.75em] px-[1em] pt-[0.6em]">
          <Face face={me} size={42} />
          <div className="grid min-w-0 flex-1 content-start gap-[0.9em] pb-[1em]">
            <textarea className="ph-write" value={text} onChange={(e) => change({ text: e.target.value })} aria-label="Your post" placeholder={`What is ${me.name} up to?`} autoFocus rows={Math.min(12, Math.max(4, text.split("\n").length + Math.floor(text.length / 38)))} />
            {film && (
              <div className="relative">
                <Film key={film.id} picture={film} />
                <button type="button" className="ph-tap absolute top-1 right-1 bg-black/70 text-white" onClick={() => change({ images: [] })} aria-label="Take the video off">
                  <X className="size-[1.1em]" />
                </button>
                <label className="mt-[0.7em] grid gap-[0.3em] text-[0.93em] font-semibold">
                  Say what it shows, for people who cannot see it
                  <input className="ph-field font-normal" value={film.alt} maxLength={200} onChange={(e) => touch(film.id, { alt: e.target.value })} placeholder="Somebody in red, for about a second" />
                </label>
              </div>
            )}
            {images.length > 0 && !film && (
              <ul className="grid grid-cols-2 gap-[0.5em]">
                {images.map((i) => (
                  <li key={i.id} className="relative aspect-square overflow-hidden rounded-md">
                    <button type="button" className="size-full" onClick={() => setEdit(i.id)} aria-label="Choose what matters in this picture, and describe it">
                      <Shot picture={i} sizes="200px" />
                      <span className="ph-tool absolute bottom-1 left-1">
                        <Crosshair className="size-[1em]" /> {i.alt ? "Described" : "Edit"}
                      </span>
                    </button>
                    <button type="button" className="ph-tap absolute top-1 right-1 bg-black/70 text-white" onClick={() => change({ images: images.filter((x) => x.id !== i.id) })} aria-label="Take this picture off">
                      <X className="size-[1.1em]" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {poll && (
              <fieldset className="grid gap-[0.5em] rounded-md border p-[0.8em]">
                <legend className="px-[0.3em] text-[0.88em] font-semibold text-muted-foreground">Poll</legend>
                {poll.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-[0.3em]">
                    <input className="ph-field" value={o} maxLength={LIMITS.option} aria-label={`Answer ${i + 1}`} placeholder={`Answer ${i + 1}`} onChange={(e) => change({ poll: { ...poll, options: poll.options.map((x, j) => (j === i ? e.target.value : x)) } })} />
                    {poll.options.length > POLL.minOptions && (
                      <button type="button" className="ph-tap" onClick={() => change({ poll: { ...poll, options: poll.options.filter((_, j) => j !== i) } })} aria-label={`Take answer ${i + 1} out`}>
                        <X className="size-[1.1em]" />
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-[0.6em]">
                  {poll.options.length < POLL.maxOptions && (
                    <Pill onClick={() => change({ poll: { ...poll, options: [...poll.options, ""] } })}>
                      <Plus className="size-[1em]" /> Add an answer
                    </Pill>
                  )}
                  <label className="flex items-center gap-[0.5em] text-[0.93em]">
                    Open for
                    <select className="ph-field w-auto" value={poll.days} onChange={(e) => change({ poll: { ...poll, days: Number(e.target.value) } })}>
                      {Array.from({ length: POLL.maxDays }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i === 0 ? "1 day" : `${i + 1} days`}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </fieldset>
            )}
            {attach && (
              <div className="ph-attached">
                <span className="ph-attached-mark">{attach.kind === "event" ? <Waypoints /> : <BookOpen />}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{attach.title}</span>
                <button type="button" className="ph-tap" onClick={() => change({ attach: null })} aria-label="Take it off">
                  <X className="size-[1.1em]" />
                </button>
              </div>
            )}
          </div>
        </div>
      </Body>
      <div className="ph-compose flex items-center gap-[0.15em]">
        {upload.pick("Pictures for your post", (r) => setDraft((d) => (d.images.length >= LIMITS.images ? d : (drafts.set(me.id, { ...d, images: [...d.images, r.image] }), drafts.get(me.id)!))), LIMITS.images - images.length)}
        <PictureButton onClick={upload.open} busy={upload.busy} label={poll || film ? "A post can have pictures, a video or a poll" : "Add up to four pictures"} disabled={images.length >= LIMITS.images || poll !== null || film !== undefined} />
        <VideoButton onClick={() => setFilming(true)} label={poll || images.length > 0 ? "A post can have pictures, a video or a poll" : "Add a video"} disabled={images.length > 0 || poll !== null || upload.busy} />
        <button type="button" className="ph-tap text-(--p-link)" onClick={() => change({ poll: poll ? null : { options: ["", ""], days: 1 } })} disabled={images.length > 0} aria-pressed={poll !== null} aria-label={poll ? "Take the poll off" : images.length > 0 ? "A post can have pictures, a video or a poll" : "Add a poll"}>
          {poll ? <Trash2 className="size-[1.35em]" /> : <ChartBarDecreasing className="size-[1.4em]" />}
        </button>
        <button type="button" className="ph-tap text-(--p-link)" onClick={() => setAttaching(true)} aria-label="Link a thread or a Time Stream event">
          <Paperclip className="size-[1.35em]" />
        </button>
        <button type="button" className="ph-pill ml-[0.3em]" onClick={() => change({ friends: !friends })} aria-label={friends ? "Only friends can see it. Change to everyone." : "Everyone can see it. Change to friends only."}>
          {friends ? <Lock className="size-[1em]" /> : <Globe className="size-[1em]" />}
          {friends ? "Friends" : "Everyone"}
        </button>
        <span className={cn("num ml-auto pr-[0.4em] font-semibold", left < 0 ? "text-destructive" : left <= 60 ? "text-(--p-link)" : "text-muted-foreground")} aria-label={`${left} characters left`}>
          {left}
        </span>
      </div>
      <AddVideo open={filming} onClose={() => setFilming(false)} onDone={(video) => change({ images: [video] })} />
      <Attachments open={attaching} onClose={() => setAttaching(false)} pick={(a) => (change({ attach: a }), setAttaching(false))} />
      <Sheet open={picture !== undefined} onClose={() => setEdit(null)} title="What matters most?" about="Tap the spot that has to stay in view when the picture is cut to fit.">
        {picture && (
          <div className="grid gap-[0.9em] px-[1.1em]">
            <div
              className="relative mx-auto max-w-full cursor-crosshair"
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                const at = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
                touch(picture.id, { focalX: at((e.clientX - box.left) / box.width), focalY: at((e.clientY - box.top) / box.height) });
              }}
            >
              <Image src={picture.src} alt="" width={picture.width} height={picture.height} className="max-h-[17em] w-auto rounded-md" />
              <span className="ph-focus" style={{ left: `${picture.focalX * 100}%`, top: `${picture.focalY * 100}%` }} />
            </div>
            <label className="grid gap-[0.3em] text-[0.93em] font-semibold">
              Describe it for people who cannot see it
              <input className="ph-field font-normal" value={picture.alt} maxLength={200} onChange={(e) => touch(picture.id, { alt: e.target.value })} placeholder="A cape on a gargoyle, in the rain" />
            </label>
            <Pill solid onClick={() => setEdit(null)}>
              Done
            </Pill>
          </div>
        )}
      </Sheet>
    </>
  );
}

function Attachments({ open, onClose, pick }: { open: boolean; onClose: () => void; pick: (a: Attach) => void }) {
  const { data } = useData<Attachable>(open ? "attachable" : null, 60_000);
  return (
    <Sheet open={open} onClose={onClose} title="Link to something" about="Threads your character wrote in, and their events on the Time Stream.">
      {!data ? (
        <Waiting rows={3} />
      ) : data.threads.length + data.events.length === 0 ? (
        <Empty title="Nothing to link yet">Write in a thread first. Every thread also has its own “Share on Pulse” button.</Empty>
      ) : (
        <ul>
          {data.threads.map((t) => (
            <li key={t.id}>
              <button type="button" className="ph-row w-full text-left" onClick={() => pick({ kind: "thread", id: t.id, title: t.title })}>
                <BookOpen className="size-[1.3em] shrink-0" />
                <span className="min-w-0 truncate font-semibold">{t.title}</span>
              </button>
            </li>
          ))}
          {data.events.map((t) => (
            <li key={t.id}>
              <button type="button" className="ph-row w-full text-left" onClick={() => pick({ kind: "event", id: t.id, title: t.title })}>
                <Waypoints className="size-[1.3em] shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{t.title}</span>
                  <span className="block truncate text-[0.88em] text-muted-foreground">{t.era}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
