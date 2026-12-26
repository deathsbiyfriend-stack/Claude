"use client";
import { useEffect, useRef, useState } from "react";
import { youtubePage, type Video } from "@/lib/youtube";

// The parts of YouTube's own player we use: https://developers.google.com/youtube/iframe_api_reference
type Player = { playVideo(): void; pauseVideo(): void; setVolume(volume: number): void; destroy(): void };
type Options = { width: string; height: string; videoId: string; playerVars: Record<string, string | number>; events: { onReady(): void; onStateChange(e: { data: number }): void; onError(e: { data: number }): void } };
declare global {
  interface Window {
    YT?: { Player?: new (element: HTMLElement, options: Options) => Player };
    onYouTubeIframeAPIReady?: () => void;
  }
}
const PLAYING = 1;

let loading: Promise<void> | null = null;
/** Fetches YouTube's player the first time somebody plays a video, and never before. */
const loadPlayer = () =>
  (loading ??= new Promise<void>((resolve, reject) => {
    if (window.YT?.Player) return resolve();
    window.onYouTubeIframeAPIReady = resolve;
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("YouTube did not load"));
    };
    document.head.append(script);
  }));

const visible = () =>
  new Promise<void>((resolve) => {
    if (!document.hidden) return resolve();
    const look = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", look);
      resolve();
    };
    document.addEventListener("visibilitychange", look);
  });

/**
 * A YouTube video that starts as it appears. YouTube asks that its player is never hidden, covered or
 * smaller than 200 by 200, so whoever uses this has to leave it that much room.
 */
export function YouTube({ video, quiet, onPlay }: { video: Video; /** Pauses it, because something else is playing. */ quiet: boolean; onPlay: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const played = useRef(onPlay);
  useEffect(() => {
    played.current = onPlay;
  });
  const { id, start } = video;

  useEffect(() => {
    let gone = false;
    const frame = box.current!;
    const holder = document.createElement("div");
    frame.append(holder);
    Promise.all([loadPlayer(), visible()])
      .then(() => {
        if (gone) return;
        const made = new window.YT!.Player!(holder, {
          width: "100%",
          height: "100%",
          videoId: id,
          playerVars: { autoplay: 1, playsinline: 1, loop: 1, playlist: id, rel: 0, start, origin: location.origin },
          events: {
            onReady: () => {
              if (gone) return;
              player.current = made;
              made.setVolume(60);
            },
            onStateChange: ({ data }) => data === PLAYING && played.current(),
            onError: ({ data }) => setProblem(data === 101 || data === 150 ? "Whoever uploaded this video does not let it play here." : data === 100 ? "This video is gone, or private." : "YouTube could not play this here."),
          },
        });
        if (gone) made.destroy();
      })
      .catch(() => !gone && setProblem("YouTube did not load. An ad blocker may be in the way."));
    return () => {
      gone = true;
      player.current?.destroy();
      player.current = null;
      frame.replaceChildren();
    };
  }, [id, start]);

  useEffect(() => {
    if (quiet) player.current?.pauseVideo();
  }, [quiet]);

  return (
    <div>
      <div ref={box} className="aspect-video min-h-[200px] w-full overflow-hidden rounded-md bg-black [&_iframe]:size-full" />
      {problem && (
        <p role="alert" className="mt-2 text-sm">
          {problem}{" "}
          <a href={youtubePage(video)} target="_blank" rel="noopener" className="inline-link">
            Open it on YouTube
          </a>
        </p>
      )}
    </div>
  );
}
