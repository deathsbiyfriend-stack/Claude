"use client";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import AudioPlayer, { useAudioPlayerPlayback, useAudioPlayerTrack } from "react-modern-audio-player";
import "react-modern-audio-player/dist/index.css";
import type { Track } from "@/lib/tracks";
import { cn } from "@/lib/utils";
import { useMusic, type PlayRequest } from "./providers/music-provider";
import { Button } from "./ui/button";

/** Links the player's own state to the rest of the site. Has to sit inside AudioPlayer. */
function Bridge({ request }: { request: PlayRequest | null }) {
  const { isPlaying, play, pause } = useAudioPlayerPlayback();
  const { playList, setTrack } = useAudioPlayerTrack();
  const { setPlaying } = useMusic();
  const handled = useRef<number | null>(null);

  useEffect(() => setPlaying(isPlaying), [isPlaying, setPlaying]);
  useEffect(() => {
    if (!request || handled.current === request.nonce) return;
    if (request.trackId === null) {
      handled.current = request.nonce;
      pause();
      return;
    }
    const index = playList.findIndex((t) => t.id === request.trackId);
    if (index < 0) return; // the track arrives with the next playlist update
    handled.current = request.nonce;
    setTrack(index);
    play();
  }, [request, playList, setTrack, play, pause]);
  return null;
}

export default function MusicDock({ tracks, request, dark }: { tracks: Track[]; request: PlayRequest | null; dark: boolean }) {
  const { open, setOpen } = useMusic();
  // Leaves room under the page so the dock never covers the last control.
  useEffect(() => {
    document.body.style.paddingBottom = open ? "5.5rem" : "";
    return () => void (document.body.style.paddingBottom = "");
  }, [open]);

  return (
    <section aria-label="Music player" className={cn("fixed inset-x-0 bottom-0 z-40 border-t bg-popover", !open && "hidden")}>
      <div className="page flex items-center gap-2 py-1.5">
        <div className="min-w-0 flex-1">
          <AudioPlayer
            playList={tracks}
            colorScheme={dark ? "dark" : "light"}
            audioInitialState={{ curPlayId: tracks[0].id, volume: 0.6, repeatType: "ALL" }}
            activeUI={{ playButton: true, prevNnext: true, volume: true, volumeSlider: true, trackInfo: true, artwork: true, trackTime: true, progress: "bar", playList: "unSortable" }}
            placement={{ playList: "top", volumeSlider: "top" }}
          >
            <AudioPlayer.CustomComponent id="bridge">
              <Bridge request={request} />
            </AudioPlayer.CustomComponent>
          </AudioPlayer>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Hide music player">
          <X />
        </Button>
      </div>
    </section>
  );
}
