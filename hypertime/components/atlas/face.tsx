import Image from "next/image";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Somebody as a light on a map: round, with the colour of their team around them. */
export function Face({ name, src, size = 44, ring, stale, className }: { name: string; src: string | null; size?: number; ring?: string | null; /** Nobody has seen them for a while. */ stale?: boolean; className?: string }) {
  return (
    <span className={cn("atlas-face", className)} data-stale={stale || undefined} style={{ width: size, height: size, "--ring": ring ?? "#c3cfdf", fontSize: size * 0.4 } as CSSProperties}>
      {src ? <Image src={src} alt="" width={size * 2} height={size * 2} draggable={false} className="size-full object-cover object-top" /> : <span aria-hidden>{[...name][0]?.toUpperCase()}</span>}
    </span>
  );
}
