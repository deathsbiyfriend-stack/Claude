import type { CSSProperties, ReactNode } from "react";
import { accentTheme } from "@/lib/accent";
import type { ProfileStyle } from "@/lib/profile-style";
import { cn } from "@/lib/utils";
import { UserAvatar } from "../avatar";

/** Sixteen points, alternating between the rim and a little way in. */
const BURST = `polygon(${Array.from({ length: 32 }, (_, i) => {
  const reach = i % 2 === 0 ? 50 : 41;
  const angle = (i / 32) * Math.PI * 2;
  return `${(50 + reach * Math.sin(angle)).toFixed(2)}% ${(50 - reach * Math.cos(angle)).toFixed(2)}%`;
}).join(", ")})`;

const SHAPES: Record<Exclude<ProfileStyle["frame"], "circle" | "burst">, string> = {
  hexagon: "polygon(50% 0, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)",
  shield: "polygon(6% 0, 94% 0, 94% 56%, 82% 76%, 50% 100%, 18% 76%, 6% 56%)",
  panel: "polygon(0 4%, 97% 0, 100% 94%, 5% 100%)",
};

/** For the element around a whole profile, so the accent colour can take over from the site's gold inside it. */
export function accentProps(accent: string | null) {
  if (!accent) return {};
  const { fill, onFill, dark, light } = accentTheme(accent);
  const side = (prefix: string, colors: Record<string, string>) => Object.entries(colors).map(([name, value]) => [`--${prefix}-${name}`, value]);
  return { "data-accent": accent, style: { "--fill": fill, "--on-fill": onFill, ...Object.fromEntries([...side("d", dark), ...side("l", light)]) } as CSSProperties };
}

/** The player's picture in the frame they chose. */
export function FramedAvatar({ user, frame, size = 136, className }: { user: { username: string; avatarUrl: string | null }; frame: ProfileStyle["frame"]; size?: number; className?: string }) {
  const rim = Math.max(3, Math.round(size * 0.045));
  const whole = size + rim * 2;
  const box = { width: whole, height: whole };
  if (frame === "circle")
    return (
      <span className={cn("frame grid shrink-0 place-items-center rounded-full", className)} style={box}>
        <UserAvatar user={user} size={size} />
      </span>
    );
  if (frame === "burst")
    return (
      <span className={cn("relative grid shrink-0 place-items-center", className)} style={box}>
        <span className="frame-solid absolute inset-0 animate-[spin_28s_linear_infinite]" style={{ clipPath: BURST }} />
        <UserAvatar user={user} size={Math.round(whole * 0.76)} className="relative" />
      </span>
    );
  const clipPath = SHAPES[frame];
  return (
    <span className={cn("frame-solid grid shrink-0 place-items-center", className)} style={{ ...box, clipPath }}>
      <span style={{ clipPath, width: size, height: size }}>
        <UserAvatar user={user} size={size} className="rounded-none" />
      </span>
    </span>
  );
}

const LETTERING: Record<ProfileStyle["lettering"], string> = {
  masthead: "display",
  wide: "text-[0.7em] leading-tight font-extrabold uppercase [font-stretch:125%]",
  story: "font-prose text-[0.88em] leading-tight font-semibold italic [font-stretch:100%]",
};

/** Their name, in the lettering and treatment they chose. Sized by whatever it sits in. */
export function ProfileName({ look, children }: { look: Pick<ProfileStyle, "name" | "lettering">; children: string }) {
  return (
    <span className={cn("inline-block max-w-full [overflow-wrap:anywhere]", LETTERING[look.lettering], look.name !== "plain" && `name-${look.name}`)}>
      {children}
    </span>
  );
}

/** The pattern behind the top of a profile, fading out as the page goes on. */
export function Backdrop({ pattern, className }: { pattern: ProfileStyle["backdrop"]; className?: string }) {
  return pattern === "none" ? null : <div className={cn(`backdrop-${pattern} pointer-events-none absolute inset-x-0 top-0 h-full max-h-[52rem]`, className)} aria-hidden />;
}

/**
 * Picture, name and line, laid out the same on the profile and in the preview. Only the picture reaches up
 * over the banner: a name on top of someone's artwork is a name nobody can read. Sizes follow the container.
 */
export function ProfileHeading({ user, look, as: Name = "h1", compact = false, children, below }: { user: { username: string; avatarUrl: string | null }; look: ProfileStyle; as?: "h1" | "p"; compact?: boolean; children?: ReactNode; below?: ReactNode }) {
  return (
    <div className={cn("relative flex items-start gap-x-6", !compact && "flex-wrap")}>
      <FramedAvatar user={user} frame={look.frame} size={compact ? 84 : 136} className={compact ? "-mt-8" : "-mt-16"} />
      <div className={cn("min-w-0 flex-1", compact ? "pt-3" : "basis-64 pt-3 @2xl:pt-4")}>
        <Name className={cn("leading-none", compact ? "text-3xl" : "text-4xl @2xl:text-6xl")}>
          <ProfileName look={look}>{user.username}</ProfileName>
        </Name>
        {look.tagline && <p className={cn("max-w-[46ch] font-semibold [overflow-wrap:anywhere]", compact ? "mt-1.5 leading-tight" : "mt-2.5 text-xl leading-snug")}>{look.tagline}</p>}
        {below}
      </div>
      {children && <div className="flex flex-wrap items-end gap-x-8 gap-y-4 pt-4 @2xl:pt-6">{children}</div>}
    </div>
  );
}
