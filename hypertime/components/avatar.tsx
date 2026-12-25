import Image from "next/image";
import { cn } from "@/lib/utils";
import { Figure, type Loadout } from "./cosmetics";

/** One navy pixel, stretched. Shows while a portrait loads, in place of a blank box. */
export const BLUR = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0IiBoZWlnaHQ9IjUiPjxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDI9IjAiIHkyPSIxIj48c3RvcCBzdG9wLWNvbG9yPSIjMzQ0NThjIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMTIxZDRiIi8+PC9saW5lYXJHcmFkaWVudD48cmVjdCB3aWR0aD0iNCIgaGVpZ2h0PSI1IiBmaWxsPSJ1cmwoI2cpIi8+PC9zdmc+";

const TINTS = ["#1c5fd0", "#a81c33", "#8a6100", "#157a43", "#6a45c4", "#a44a0c"];
const tint = (name: string) => TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];

/** A player. Round, so it never reads as a character portrait, which is always square-cut. */
export function UserAvatar({ user, size = 36, className }: { user: { username: string; avatarUrl: string | null }; size?: number; className?: string }) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white uppercase", className)} style={{ width: size, height: size, background: tint(user.username), fontSize: size * 0.4 }} aria-hidden>
      {user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={size * 2} height={size * 2} className="h-full w-full object-cover" /> : user.username.slice(0, 2)}
    </span>
  );
}

/** A character. Falls back to the mannequin in whatever they have equipped. */
export function Portrait({ src, name, loadout, sizes = "160px", preload, className }: { src: string | null | undefined; name: string; loadout?: Loadout; sizes?: string; preload?: boolean; className?: string }) {
  return (
    <span className={cn("relative block aspect-[4/5] shrink-0 overflow-hidden rounded-sm bg-secondary", className)}>
      {src ? (
        <Image src={src} alt={`Portrait of ${name}`} fill sizes={sizes} placeholder="blur" blurDataURL={BLUR} preload={preload} className="object-cover object-top" />
      ) : (
        <Figure loadout={loadout} bust />
      )}
    </span>
  );
}
