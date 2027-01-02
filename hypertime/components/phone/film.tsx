"use client";
import { Clapperboard, Play, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMusic } from "@/components/providers/music-provider";
import { YouTube } from "@/components/youtube";
import type { Picture } from "@/lib/phone/view";
import { CLIP } from "@/lib/phone/words";
import { cn } from "@/lib/utils";
import { Pill, Sheet, Shot } from "./bits";
import { FilmError, lookAt, makeFilm, type Filmed } from "./film-maker";
import { usePhone } from "./use-phone";

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Only one of them plays at a time, the forum's music included. */
let playing: HTMLVideoElement | null = null;

/** A video in a post. Until somebody presses it there is only its cover, which costs nobody any data. */
export function Film({ picture, on: started = false, whole }: { picture: Picture; on?: boolean; /** As large as there is room, over everything else. */ whole?: boolean }) {
  const [on, setOn] = useState(started);
  const music = useMusic();
  const { src, youtube, seconds } = picture.video!;
  const shape = { aspectRatio: youtube ? 16 / 9 : Math.min(1.9, Math.max(0.72, picture.width / picture.height)) };
  if (!on)
    return (
      <button type="button" className="ph-film" style={shape} onClick={(e) => (e.stopPropagation(), setOn(true))} aria-label={`Play the video${picture.alt ? `: ${picture.alt}` : ""}${seconds ? `, ${clock(seconds)} long` : ""}`}>
        <Shot picture={picture} bare />
        <span className="ph-play" aria-hidden>
          <Play />
        </span>
        {(seconds || youtube) && (
          <span className="ph-length num" aria-hidden>
            {youtube ? "YouTube" : clock(seconds!)}
          </span>
        )}
      </button>
    );
  if (youtube) {
    const [id, start] = youtube.split(":");
    return (
      <div onClick={(e) => e.stopPropagation()} data-film>
        <YouTube video={{ id, start: Number(start ?? 0) }} quiet={music.playing} onPlay={() => (playing?.pause(), music.stop())} />
      </div>
    );
  }
  return (
    <video
      className="ph-film"
      data-film
      data-whole={whole || undefined}
      style={whole ? undefined : shape}
      src={src!}
      poster={picture.src}
      controls
      autoPlay
      playsInline
      preload="metadata"
      aria-label={picture.alt || "Video"}
      onClick={(e) => e.stopPropagation()}
      onPlay={(e) => {
        if (playing !== e.currentTarget) playing?.pause();
        playing = e.currentTarget;
        music.stop();
      }}
    />
  );
}

/** The clip in a story. It starts by itself, with its sound if the browser allows that. */
export function StoryFilm({ picture, paused, muted, onMuted, onTime, onEnd, onBroken }: { picture: Picture; paused: boolean; muted: boolean; onMuted: () => void; onTime: (share: number) => void; onEnd: () => void; onBroken: () => void }) {
  const box = useRef<HTMLVideoElement>(null);
  const told = useRef({ onMuted, onTime });
  const { stop } = useMusic();
  useEffect(() => {
    told.current = { onMuted, onTime };
  });
  useEffect(() => {
    const film = box.current!;
    if (paused) return film.pause();
    playing?.pause();
    stop();
    film.play().catch((e: Error) => {
      // Without a tap on the page some browsers only play what makes no noise.
      if (e.name !== "NotAllowedError" || film.muted) return;
      film.muted = true;
      told.current.onMuted();
      film.play().catch(() => undefined);
    });
    let frame = requestAnimationFrame(function draw() {
      if (film.duration > 0) told.current.onTime(film.currentTime / film.duration);
      frame = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(frame);
  }, [paused, stop]);
  return <video ref={box} src={picture.video!.src!} poster={picture.src} muted={muted} playsInline preload="auto" className="absolute inset-0 size-full object-contain" aria-label={picture.alt || "Video"} onEnded={onEnd} onError={onBroken} />;
}

type Chosen = { file: File; url: string; about: Filmed };
/** Chooses a video from this phone, or from YouTube. Up to a minute of it is made small here, and then sent. */
export function AddVideo({ open, onClose, onDone, story }: { open: boolean; onClose: () => void; onDone: (picture: Picture) => void; /** A story plays by itself, which YouTube does not allow. */ story?: boolean }) {
  const { call, attempt, tell } = usePhone();
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [start, setStart] = useState(0);
  const [sound, setSound] = useState(true);
  const [link, setLink] = useState("");
  const [trouble, setTrouble] = useState<string | null>(null);
  const [share, setShare] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const url = chosen?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const clear = () => {
    setChosen(null);
    setStart(0);
    setSound(true);
    setLink("");
    setTrouble(null);
    setShare(null);
  };
  const shut = () => {
    if (busy) return;
    clear();
    onClose();
  };
  const take = (picture: Picture) => {
    clear();
    onDone(picture);
    onClose();
  };
  const choose = async (file: File) => {
    setTrouble(null);
    setBusy(true);
    try {
      const about = await lookAt(file);
      setStart(0);
      setChosen({ file, url: URL.createObjectURL(file), about });
    } catch (e) {
      setTrouble(e instanceof FilmError ? e.message : "That file could not be read as a video.");
    }
    setBusy(false);
  };
  const send = async () => {
    if (!chosen) return;
    setTrouble(null);
    setBusy(true);
    setShare(0);
    try {
      const { film, cover, silent } = await makeFilm(chosen.file, { start, sound }, preview.current, setShare);
      setShare(1);
      const form = new FormData();
      form.set("file", film, "film");
      if (cover) form.set("cover", cover, "cover.jpg");
      const r = await attempt(() => call<{ image: Picture }>("videos", { form }));
      if (r) {
        take(r.image);
        if (silent) tell({ title: "Your video has no sound", text: "This browser could not bring it along." });
      }
    } catch (e) {
      setTrouble(e instanceof FilmError ? e.message : "That did not work. Try another video.");
    }
    setBusy(false);
    setShare(null);
  };
  const paste = async () => {
    setBusy(true);
    const r = await attempt(() => call<{ image: Picture }>("videos", { method: "POST", json: { link } }));
    setBusy(false);
    if (r) take(r.image);
  };
  const long = chosen && chosen.about.seconds > CLIP.seconds + 0.5;
  const end = chosen ? Math.min(chosen.about.seconds, start + CLIP.seconds) : 0;
  return (
    <Sheet open={open} onClose={shut} title="Add a video" about={chosen ? undefined : story ? "Up to a minute, from your phone." : "Up to a minute from your phone, or anything on YouTube."}>
      <input
        ref={input}
        type="file"
        accept="video/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Video from this phone"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void choose(file);
        }}
      />
      <div className="grid gap-[0.95em] px-[1.1em]">
        {chosen ? (
          <>
            <video ref={preview} key={chosen.url} src={chosen.url} controls={!busy} muted={!sound} playsInline preload="auto" className="mx-auto max-h-[16em] max-w-full rounded-md bg-black" aria-label="Your video" />
            {long && (
              <label className="grid gap-[0.35em] text-[0.93em]">
                <span>
                  <b>Choose the minute to show.</b> <span className="num text-muted-foreground">{`${clock(start)} to ${clock(end)} of ${clock(chosen.about.seconds)}`}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.floor(chosen.about.seconds - CLIP.seconds)}
                  step={1}
                  value={start}
                  disabled={busy}
                  onChange={(e) => {
                    setStart(Number(e.target.value));
                    if (preview.current) preview.current.currentTime = Number(e.target.value);
                  }}
                  className="ph-range"
                  aria-valuetext={`From ${clock(start)} to ${clock(end)}`}
                />
              </label>
            )}
            {chosen.about.sound && (
              <label className="ph-check">
                <input type="checkbox" checked={sound} disabled={busy} onChange={(e) => setSound(e.target.checked)} /> With its sound
              </label>
            )}
            {share !== null && (
              <div role="progressbar" aria-label="Getting the video ready" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="ph-progress">
                <i style={{ width: `${Math.max(3, share * 100)}%` }} />
              </div>
            )}
            <div className="flex gap-[0.6em]">
              <Pill className="flex-1" disabled={busy} onClick={() => setChosen(null)}>
                Another one
              </Pill>
              <Pill className="flex-1" solid disabled={busy} onClick={() => void send()}>
                {!busy ? "Use this video" : share !== null && share < 1 ? `Making it small, ${Math.round(share * 100)}%` : "Sending it"}
              </Pill>
            </div>
          </>
        ) : (
          <>
            <Pill solid disabled={busy} onClick={() => input.current?.click()} className="w-full">
              <Smartphone className="size-[1.2em]" /> {busy && !link ? "Opening it" : "Choose one on this phone"}
            </Pill>
            {!story && (
              <form
                className="grid gap-[0.5em]"
                onSubmit={(e) => {
                  e.preventDefault();
                  void paste();
                }}
              >
                <label className="grid gap-[0.35em] text-[0.93em] font-semibold">
                  Or paste a link to YouTube
                  <input className="ph-field font-normal" type="url" inputMode="url" value={link} maxLength={300} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" />
                </label>
                <Pill type="submit" disabled={busy || !link.trim()}>
                  Use this link
                </Pill>
              </form>
            )}
          </>
        )}
        {trouble && (
          <p role="alert" className="text-[0.93em] font-semibold text-destructive">
            {trouble}
          </p>
        )}
      </div>
    </Sheet>
  );
}
export const VideoButton = ({ onClick, label = "Add a video", disabled, className }: { onClick: () => void; label?: string; disabled?: boolean; className?: string }) => (
  <button type="button" className={cn("ph-tap text-(--p-link)", className)} onClick={onClick} disabled={disabled} aria-label={label}>
    <Clapperboard className="size-[1.4em]" />
  </button>
);
