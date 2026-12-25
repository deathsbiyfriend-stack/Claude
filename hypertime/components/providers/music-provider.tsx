"use client";
import dynamic from "next/dynamic";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AMBIENT_TRACKS, type Track } from "@/lib/tracks";
import { useViewer } from "../viewer-context";

// The player reads browser audio APIs as it loads, and most visits never open it.
const MusicDock = dynamic(() => import("../music-dock"), { ssr: false });

export type PlayRequest = { trackId: number; nonce: number };
type Music = {
  /** The dock is on screen. Music keeps playing when it is hidden. */
  open: boolean;
  setOpen: (open: boolean) => void;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  theme: Track | null;
  setTheme: (theme: Track | null) => void;
  play: (trackId: number) => void;
};
const MusicContext = createContext<Music | null>(null);
export function useMusic(): Music {
  const value = useContext(MusicContext);
  if (!value) throw new Error("useMusic needs MusicProvider above it.");
  return value;
}

export const THEME_TRACK_ID = 100;

export function MusicProvider({ children, dark }: { children: ReactNode; dark: boolean }) {
  const [open, setOpenState] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [theme, setTheme] = useState<Track | null>(null);
  const [request, setRequest] = useState<PlayRequest | null>(null);

  const setOpen = useCallback((next: boolean) => {
    if (next) setMounted(true);
    setOpenState(next);
  }, []);
  const play = useCallback((trackId: number) => {
    setMounted(true);
    setOpenState(true);
    setRequest({ trackId, nonce: Date.now() });
  }, []);

  const tracks = useMemo(() => (theme ? [theme, ...AMBIENT_TRACKS] : AMBIENT_TRACKS), [theme]);
  const value = useMemo(() => ({ open, setOpen, playing, setPlaying, theme, setTheme, play }), [open, setOpen, playing, theme, play]);

  return (
    <MusicContext.Provider value={value}>
      {children}
      {mounted && <MusicDock tracks={tracks} request={request} dark={dark} />}
    </MusicContext.Provider>
  );
}

/**
 * Puts a thread's theme song in the player while the thread is open. It starts by itself only for
 * players who left "Play thread themes" on. Browsers may still wait for a first click on the page.
 */
export function ThreadTheme({ src, title }: { src: string; title: string }) {
  const { setTheme, play } = useMusic();
  const autoplay = useViewer()?.settings.musicAutoplay ?? false;
  useEffect(() => {
    setTheme({ id: THEME_TRACK_ID, name: "Thread theme", writer: title, src, img: "/art/boards/watchtower.webp" });
    if (autoplay) play(THEME_TRACK_ID);
    return () => setTheme(null);
  }, [src, title, autoplay, setTheme, play]);
  return null;
}
