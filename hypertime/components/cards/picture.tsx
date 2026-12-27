import Image from "next/image";
import type { CSSProperties } from "react";
import { place } from "@/lib/cards/crop";
import type { Design } from "@/lib/cards/design";
import { FRAMES, heightOf, type Mark } from "@/lib/cards/frames";
import type { CardPicture, CardView } from "@/lib/cards/view";
import { BLUR } from "../avatar";
import { Figure } from "../cosmetics";

const TONE: Record<string, string> = { accent: "var(--c-accent)", second: "var(--c-second)", glow: "var(--c-glow)", paper: "var(--c-paper)", black: "#0b0c10", white: "#fff", bronze: "#8a5a10", gold: "#eab13a", pale: "#ffeeb5" };
const WIDTH: Record<Design["line"], number> = { none: 0, thin: 1.4, medium: 2.8, thick: 5 };
/** Auras that live behind the picture need it to leave them some room. */
const ROOM: Partial<Record<Design["aura"], number>> = { sigil: 0.84, cosmic: 0.88, sun: 0.86, divine: 0.94, aurora: 0.92 };

function Lines({ marks, h }: { marks: Mark[]; h: number }) {
  if (marks.length === 0) return null;
  return (
    <svg className="hc-lines" viewBox={`0 0 100 ${h}`} aria-hidden>
      {marks.map((m, i) => (
        <path key={i} d={m.d} fill={m.fill ? TONE[m.fill] : "none"} stroke={m.stroke && TONE[m.stroke]} strokeWidth={m.width} opacity={m.opacity} transform={m.at} strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** The ring between the picture and the edge of its light, on a grid that reaches `out` further on every side. */
const rimOf = (outline: string, h: number, out: number): CSSProperties => {
  const [w, tall] = [100 + 2 * out, h + 2 * out];
  const url = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-out} ${-out} ${w} ${tall}' preserveAspectRatio='none'><path d='${outline}' fill='none' stroke='#000' stroke-width='${out}'/></svg>`)}")`;
  return { inset: `${(-out / h) * 100}% ${-out}%`, maskImage: url, WebkitMaskImage: url };
};

const cutTo = (path: string, h: number): CSSProperties => {
  const url = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 ${h}' preserveAspectRatio='none'><path d='${path}'/></svg>`)}")`;
  return { maskImage: url, WebkitMaskImage: url };
};

/** Every portrait on a character sheet is cut to this shape when it is uploaded. */
export const SHEET = { width: 720, height: 960 };
const sheetPicture = (src: string): CardPicture => ({ id: "sheet", src, ...SHEET, alt: "", blur: BLUR, status: "APPROVED", comment: null });

/** A picture laid over its box so that the part its owner chose is the part that shows. */
function Laid({ picture, ratio, shot, px, alt, preload }: { picture: CardPicture; ratio: number; shot: Design["portrait"]; px: number; alt: string; preload?: boolean }) {
  const { width, height, left, top } = place(picture, ratio, shot);
  return (
    <Image
      src={picture.src}
      alt={alt}
      width={picture.width}
      height={picture.height}
      sizes={`${Math.ceil((px * width) / 100)}px`}
      placeholder="blur"
      blurDataURL={picture.blur as `data:image/${string}`}
      preload={preload}
      draggable={false}
      className="absolute max-w-none object-cover"
      style={{ width: `${width}%`, height: `${height}%`, left: `${left}%`, top: `${top}%` }}
    />
  );
}

/** The portrait: aura behind, picture cut to the frame, frame on top. `px` is how wide it is drawn at most. */
export function CardPortrait({ view, design, px, preload }: { view: CardView; design: Design; px: number; preload?: boolean }) {
  const frame = FRAMES[design.frame];
  const h = heightOf(design.frame, design.shape);
  const ratio = 100 / h;
  const outline = frame.outline(h);
  const marks = frame.marks?.(h) ?? [];
  const chosen = view.pictures.find((p) => p.id === design.portrait.picture);
  const picture = chosen ?? (view.portraitUrl ? sheetPicture(view.portraitUrl) : null);
  const name = view.alias || view.name;
  const share = Math.min(frame.scale ?? 1, ROOM[design.aura] ?? 1);
  // A small picture makes the frame smaller. Stretching it would only make it blurry.
  const widest = chosen && Math.max(64, Math.floor(place(chosen, ratio, design.portrait).sharp));
  const [above, below] = frame.reach ?? [0, 0];
  return (
    <span className="hc-pic" data-aura={design.aura} data-aura-level={design.auraStrength} data-frame={design.frame} style={{ width: `${share * 100}%`, maxWidth: widest ?? undefined, marginBlock: `${above * share}% ${below * share}%`, aspectRatio: `100 / ${h}` }}>
      {design.aura !== "none" && <span className="hc-aura" aria-hidden />}
      <Lines marks={marks.filter((m) => m.under)} h={h} />
      <span className="hc-photo" data-filter={design.filter} style={cutTo(outline, h)}>
        {picture ? (
          <Laid picture={picture} ratio={ratio} shot={design.portrait} px={px * share} alt={picture.alt || `Portrait of ${name}`} preload={preload} />
        ) : (
          <Figure loadout={view.loadout} bust className="absolute inset-0" />
        )}
        {design.aura !== "none" && <span className="hc-over" aria-hidden />}
        {picture?.status === "PENDING" && <span className="hc-review">Under review</span>}
      </span>
      <Lines h={h} marks={[...(frame.bare || design.line === "none" ? [] : [{ d: outline, stroke: "accent" as const, width: WIDTH[design.line] }]), ...marks.filter((m) => !m.under)]} />
      {frame.lit && <span className="hc-rim" style={rimOf(outline, h, frame.lit)} aria-hidden />}
      {design.aura !== "none" && <span className="hc-air" aria-hidden />}
    </span>
  );
}

/** Behind the top of the card, fading into its background. */
export function CardBanner({ view, design, px }: { view: CardView; design: Design; px: number }) {
  const picture = view.pictures.find((p) => p.id === design.banner.picture);
  if (!picture) return null;
  return (
    <span className="hc-banner" data-filter={design.filter} aria-hidden>
      <span className="absolute inset-0 overflow-hidden">
        <Laid picture={picture} ratio={2.6} shot={design.banner} px={px} alt="" />
      </span>
    </span>
  );
}
