"use client";
import { X } from "lucide-react";
import type { Video } from "@/lib/youtube";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { YouTube } from "./youtube";

/** A thread's theme from YouTube, in the corner. Closing it is what stops it: YouTube does not allow a hidden player. */
export default function VideoBox({ video, quiet, raised, onPlay, onClose }: { video: Video; quiet: boolean; /** The music player is open underneath. */ raised: boolean; onPlay: () => void; onClose: () => void }) {
  return (
    <section aria-label="Thread theme" className={cn("fixed right-2 z-40 w-[min(22rem,calc(100vw-1rem))] rounded-md border bg-popover p-2 shadow-lg", raised ? "bottom-[5.75rem]" : "bottom-2")}>
      <div className="mb-1 flex items-center justify-between gap-3 pl-1">
        <p className="font-bold">Thread theme</p>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close the video">
          <X />
        </Button>
      </div>
      <YouTube video={video} quiet={quiet} onPlay={onPlay} />
    </section>
  );
}
