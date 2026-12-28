"use client";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AMBIENT_TRACKS, type Track } from "@/lib/tracks";
import { youtubeVideo, type Video } from "@/lib/youtube";
import { useViewer } from "../viewer-context";

// The player reads browser audio APIs as it loads, and most visits never open it.
const MusicDock = dynamic(() => import("../music-dock"), { ssr: false });
const VideoBox = dynamic(() => import("../video-box"), { ssr: false });

/** A null track means stop. */
export type PlayRequest = { trackId: number | null; nonce: number };
type Music = {
  /** The dock is on screen. Music keeps playing when it is hidden. */
  open: boolean;
  setOpen: (open: boolean) => void;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  theme: Track | null;
  /** The YouTube video in the corner, when a thread's theme is one. */
  video: Video | null;
  /** Offers a thread's theme, and starts it if asked to. Returns what to call on the way out. */
  enterTheme: (theme: Track, autoplay: boolean) => () => void;
  play: (trackId: number) => void;
  /** Stops whatever is playing here, because something else has started. */
  stop: () => void;
};
const MusicContext = createContext<Music | null>(null);
export function useMusic(): Music {
  const value = useContext(MusicContext);
  if (!value) throw new Error("useMusic needs MusicProvider above it.");
  return value;
}

export const THEME_TRACK_ID = 100;

export function MusicProvider({ children, dark }: { children: ReactNode; dark: boolean }) {
  // The phone has the screen to itself. Music plays on out of sight, but YouTube does not allow that for a video.
  const onPhone = usePathname().startsWith("/phone");
  const [wanted, setOpenState] = useState(false);
  const open = wanted && !onPhone;
  const [mounted, setMounted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [theme, setTheme] = useState<Track | null>(null);
  const [request, setRequest] = useState<PlayRequest | null>(null);
  const [video, setVideo] = useState<Video | null>(null);

  if (onPhone && video) setVideo(null);

  const setOpen = useCallback((next: boolean) => {
    if (next) setMounted(true);
    setOpenState(next);
  }, []);
  const current = useRef<Track | null>(null);
  const hush = useCallback(() => setRequest({ trackId: null, nonce: Date.now() }), []);
  const play = useCallback((trackId: number) => {
    const clip = trackId === THEME_TRACK_ID ? youtubeVideo(current.current?.src) : null;
    setVideo(clip);
    if (clip) return;
    setMounted(true);
    setOpenState(true);
    setRequest({ trackId, nonce: Date.now() });
  }, []);
  const stop = useCallback(() => {
    hush();
    setVideo(null);
  }, [hush]);

  const now = useRef({ playing, open });
  useEffect(() => {
    now.current = { playing, open };
  });
  const enterTheme = useCallback(
    (next: Track, autoplay: boolean) => {
      const before = now.current;
      const isVideo = youtubeVideo(next.src) !== null;
      current.current = next;
      setTheme(next);
      if (autoplay) play(next.id);
      return () => {
        current.current = null;
        setTheme(null);
        if (isVideo) {
          if (autoplay) setVideo(null);
          return;
        }
        // Leave things as they were: a theme that started by itself also stops by itself.
        if (!autoplay || before.playing) return;
        stop();
        if (!before.open) setOpen(false);
      };
    },
    [play, stop, setOpen],
  );

  const tracks = useMemo(() => (theme && !youtubeVideo(theme.src) ? [theme, ...AMBIENT_TRACKS] : AMBIENT_TRACKS), [theme]);

  // Leaves room under the page, so neither player ever covers the last control.
  useEffect(() => {
    document.body.style.paddingBottom = open || video ? `${(open ? 5.5 : 0) + (video ? 16.5 : 0)}rem` : "";
    return () => void (document.body.style.paddingBottom = "");
  }, [open, video]);

  const value = useMemo(() => ({ open, setOpen, playing, setPlaying, theme, video, enterTheme, play, stop }), [open, setOpen, playing, theme, video, enterTheme, play, stop]);

  return (
    <MusicContext.Provider value={value}>
      {children}
      {mounted && <MusicDock tracks={tracks} request={request} dark={dark} />}
      {video && <VideoBox video={video} quiet={playing} raised={open} onPlay={hush} onClose={() => setVideo(null)} />}
    </MusicContext.Provider>
  );
}

/**
 * Puts a thread's theme song in the player while the thread is open. It starts by itself only for
 * players who left "Play thread themes" on. Browsers may still wait for a first click on the page.
 */
export function ThreadTheme({ src, title }: { src: string; title: string }) {
  const { enterTheme } = useMusic();
  const autoplay = useViewer()?.settings.musicAutoplay ?? false;
  useEffect(() => enterTheme({ id: THEME_TRACK_ID, name: "Thread theme", writer: title, src, img: "/art/boards/watchtower.webp" }, autoplay), [src, title, autoplay, enterTheme]);
  return null;
}
