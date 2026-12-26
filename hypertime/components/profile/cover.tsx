"use client";
import { Pause, Play } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { isScene } from "@/lib/scenes";
import { cn } from "@/lib/utils";
import { BLUR } from "../avatar";
import { useViewer } from "../viewer-context";
import { Scene } from "./scene";

/** The top of a profile: their banner, with their scene playing over it. Without a banner the scene brings its own sky. */
export function ProfileCover({ banner, scene, accent, preload = false }: { banner: { art: string; position?: string } | null; scene: string | undefined; accent: string | null; preload?: boolean }) {
  const [paused, setPaused] = useState(false);
  // The server knows this setting but not what the device asks for, so CSS hides the button for that one.
  const still = useViewer()?.settings.animationLevel === "reduced";
  const animated = isScene(scene) ? scene : null;
  return (
    <div className={cn("relative overflow-hidden bg-well", banner || animated ? "h-44 @2xl:h-72" : "h-24 @2xl:h-28")}>
      {banner && <Image src={banner.art} alt="" fill preload={preload} quality={88} sizes="100vw" placeholder="blur" blurDataURL={BLUR} className="object-cover" style={{ objectPosition: banner.position }} />}
      {animated && <Scene scene={animated} accent={accent} sky={!banner} paused={paused} />}
      <div className="cover-edge absolute inset-x-0 bottom-0 h-1.5" />
      {animated && !still && (
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? "Play the animation" : "Pause the animation"}
          className="absolute right-3 bottom-4 grid motion-reduce:hidden size-9 place-items-center rounded-full bg-black/45 text-white outline-none hover:bg-black/70 focus-visible:ring-3 focus-visible:ring-white"
        >
          {paused ? <Play className="size-4 fill-current" /> : <Pause className="size-4 fill-current" />}
        </button>
      )}
    </div>
  );
}
