import Image from "next/image";
import type { CSSProperties } from "react";
import type { Interior } from "@/lib/comics/interior";
import type { Panel } from "@/lib/comics/compose";
import { cn } from "@/lib/utils";
import { Voice } from "./voices";

/** Where the camera is. Each panel gets one from its seed, so nothing moves about between two visits. */
const SHOTS = [
  { at: "50% 12%", zoom: 1.02 },
  { at: "50% 20%", zoom: 1.45 },
  { at: "28% 10%", zoom: 1.25 },
  { at: "72% 16%", zoom: 1.3 },
  { at: "50% 34%", zoom: 1.12 },
  { at: "50% 8%", zoom: 1.8 },
];
const SETTINGS = [
  { at: "50% 50%", zoom: 1.05 },
  { at: "15% 60%", zoom: 1.5 },
  { at: "85% 45%", zoom: 1.6 },
  { at: "50% 85%", zoom: 1.35 },
  { at: "40% 30%", zoom: 1.9 },
];

/** What is behind the words: whoever is speaking, or the place where it happens. */
export function Backdrop({ panel: p, place, interior: { house }, sizes }: { panel: Panel; place: string | null; interior: Interior; sizes: string }) {
  const faces = house.faces ? (p.speaker?.pictures ?? []) : [];
  // Somebody who only tells the story, and does not say a word, leaves room for the view every now and then.
  const told = p.segments.every((s) => s.type === "TEXT" || s.type === "NARRATION");
  const view = place && (faces.length === 0 || (told && !p.opens && p.seed % 3 === 0));
  const src = view ? place : faces.length > 0 ? faces[p.seed % faces.length] : null;
  const shots = view ? SETTINGS : SHOTS;
  const shot = shots[(p.seed >>> 4) % shots.length];
  return (
    <span className="cx-back" data-tone={house.tone} data-grade={house.grade} aria-hidden>
      {src && (
        <span className="absolute inset-0" style={!view && p.seed % 5 === 2 ? { scale: "-1 1" } : undefined}>
          <Image src={src} alt="" fill sizes={sizes} style={{ objectPosition: shot.at, scale: shot.zoom, transformOrigin: shot.at }} />
        </span>
      )}
    </span>
  );
}

export function ComicPanel({ panel: p, interior, place, sizes = "320px", loose, style, className }: { panel: Panel; interior: Interior; place: string | null; sizes?: string; /** As tall as what is in it, for reading one panel at a time. */ loose?: boolean; style?: CSSProperties; className?: string }) {
  const alone = p.segments.length === 1;
  return (
    <section className={cn("cx-panel", loose && "cx-loose", className)} data-border={interior.page.border} data-quiet={p.quiet || undefined} style={style} aria-hidden={p.quiet || undefined}>
      <Backdrop panel={p} place={place} interior={interior} sizes={sizes} />
      {p.speaker && !p.quiet && <h3 className={cn("cx-name", !p.opens && "sr-only")} style={{ "--who": p.speaker.color ?? "var(--accent)" } as CSSProperties}>{p.speaker.name}</h3>}
      <div className="cx-words" data-fit data-alone={(alone && p.seed % 2 === 0) || undefined}>
        {p.segments.map((s, i) => (
          <Voice key={i} segment={s} lettering={interior.lettering} side={(i + p.seed) % 2 ? "right" : "left"} />
        ))}
      </div>
    </section>
  );
}
