"use client";
import { Pause, Play, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { youtubeVideo, type Video } from "@/lib/youtube";
import { useMusic } from "./providers/music-provider";
import { Button } from "./ui/button";
import { YouTube } from "./youtube";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A player's own theme song. Starts only when pressed. */
export function ProfileSong({ src, username }: { src: string; username: string }) {
  const video = youtubeVideo(src);
  return video ? <VideoSong video={video} username={username} /> : <FileSong src={src} username={username} />;
}

function VideoSong({ video, username }: { video: Video; username: string }) {
  const { playing, video: other, stop } = useMusic();
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md bg-card p-4">
      <div className="flex items-center gap-4">
        <Button size="icon" className="size-12 shrink-0 rounded-full" aria-label={open ? "Close theme song" : `Play ${username}'s theme song`} onClick={() => setOpen(!open)}>
          {open ? <X className="size-5" /> : <Play className="size-5 fill-current" />}
        </Button>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Theme song</p>
          <p className="text-sm text-muted-foreground">On YouTube</p>
        </div>
      </div>
      {open && (
        <div className="mt-4">
          <YouTube video={video} quiet={playing || other !== null} onPlay={stop} />
        </div>
      )}
    </div>
  );
}

function FileSong({ src, username }: { src: string; username: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const { playing: dockPlaying, video, stop } = useMusic();
  const other = dockPlaying || video !== null;
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [failed, setFailed] = useState(false);
  // The file may have loaded before React took over, in which case onLoadedMetadata never fires.
  useEffect(() => {
    const known = audio.current?.duration ?? 0;
    if (Number.isFinite(known) && known > 0) setLength(known);
  }, []);
  // One thing plays at a time: starting the forum's player, or a thread's video, stops this one.
  useEffect(() => {
    if (other) audio.current?.pause();
  }, [other]);

  return (
    <div className="flex items-center gap-4 rounded-md bg-card p-4">
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={() => {
          setPlaying(true);
          stop();
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setLength(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onError={() => setFailed(true)}
      />
      <Button
        size="icon"
        className="size-12 shrink-0 rounded-full"
        disabled={failed}
        aria-label={playing ? "Pause theme song" : `Play ${username}'s theme song`}
        onClick={() => (playing ? audio.current?.pause() : void audio.current?.play().catch(() => setFailed(true)))}
      >
        {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
      </Button>
      <div className="min-w-0 flex-1">
        <p className="font-bold">Theme song</p>
        {failed ? (
          <p className="text-sm text-muted-foreground">The link no longer plays.</p>
        ) : (
          <input
            type="range"
            min={0}
            max={length || 1}
            step={0.1}
            value={time}
            aria-label="Position"
            aria-valuetext={`${clock(time)} of ${clock(length)}`}
            onChange={(e) => {
              if (audio.current) audio.current.currentTime = Number(e.target.value);
            }}
            className="range"
            style={{ "--fill": `${(time / (length || 1)) * 100}%`, "--tone": "var(--gold)" } as CSSProperties}
          />
        )}
      </div>
      {!failed && (
        <span className="num text-sm text-muted-foreground">
          {clock(time)} / {clock(length)}
        </span>
      )}
    </div>
  );
}
