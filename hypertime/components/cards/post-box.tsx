"use client";
import Image from "next/image";
import { useMemo, type ReactNode } from "react";
import type { Design } from "@/lib/cards/design";
import { postStyle } from "@/lib/cards/post-style";
import type { CardView } from "@/lib/cards/view";
import { cn } from "@/lib/utils";
import { useViewer } from "../viewer-context";
import { useCard } from "./cards-context";

type Box = { className?: string; children: ReactNode };

/** The box around somebody's words, painted the way their player chose. app/posts.css has the drawing. */
export function PostBox({ view, design = view.design, className, children }: Box & { view: CardView; design?: Design }) {
  const style = useMemo(() => postStyle(design), [design]);
  const { paint, dark, vars, dropCap } = style ?? {};
  if (!paint)
    return (
      <div className={cn("rounded-md bg-card", dropCap && "pb-drop", className)} style={vars}>
        {children}
      </div>
    );
  const picture = view.pictures.find((p) => p.id === paint.picture.picture);
  const at = `${paint.picture.x * 100}% ${paint.picture.y * 100}%`;
  return (
    <div className={cn("pb", dropCap && "pb-drop", className)} style={vars} data-tone={dark ? "dark" : "light"} data-fill={paint.fill} data-ring={paint.ring} data-ring-width={paint.ringWidth} data-corners={paint.corners}>
      <span className="pb-back" aria-hidden>
        {picture && (
          <span className="pb-pic" data-veil={paint.veil} data-place={paint.place}>
            <span className="absolute inset-0">
              <Image src={picture.src} alt="" fill sizes="(min-width: 80rem) 72rem, 100vw" draggable={false} className="object-cover" style={{ objectPosition: at, transform: `scale(${paint.picture.zoom})`, transformOrigin: at }} />
            </span>
          </span>
        )}
        {paint.texture !== "none" && <span className="hc-texture" data-texture={paint.texture} data-level={paint.textureStrength} />}
      </span>
      {children}
      {paint.ring !== "none" && <span className="pb-ring" aria-hidden />}
    </div>
  );
}

/** How one character on this page has their posts, or null when that is the forum's own way, or how this reader wants all of them. */
export function useSpoken(id: string | null | undefined): CardView | null {
  const plain = useViewer()?.settings.plainPosts;
  const { view } = useCard(id ?? "");
  return view && !plain && postStyle(view.design) ? view : null;
}

/** The same box for a character by id. Anybody else gets a plain one. */
export function SpokenBox({ id, className, children }: Box & { id?: string | null }) {
  const view = useSpoken(id);
  return view ? (
    <PostBox view={view} className={className}>
      {children}
    </PostBox>
  ) : (
    <div className={cn("rounded-md bg-card", className)}>{children}</div>
  );
}
