import type { CSSProperties } from "react";
import type { Interior } from "@/lib/comics/interior";
import type { Segment } from "@/lib/comics/lettering";
import { fontOf, type FontKey } from "@/lib/fonts";
import { cn } from "@/lib/utils";

/** What is said, thought, whispered, screamed and heard. Every size is in hundredths of the page (--u), so a page looks the same at any size. */
type Vars = CSSProperties & Record<`--${string}`, string | number>;
export const face = (key: FontKey): Vars => {
  const font = fontOf(key)!;
  return { fontFamily: font.css, "--fs": font.scale ?? 1 };
};

const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
/** A border made of one lobe and one corner, which the browser repeats as often as it needs to. */
const cloud = (fill: string, line: string) =>
  uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="60" height="60">${[10, 30, 50].flatMap((x) => [10, 30, 50].map((y) => (x === 30 && y === 30 ? "" : `<circle cx="${x}" cy="${y}" r="9" fill="${fill}" stroke="${line}" stroke-width="2"/>`))).join("")}<rect x="8" y="8" width="44" height="44" fill="${fill}"/></svg>`);
const SPIKES = "M20 11L30 1L40 11L58 2L49 20L59 30L49 40L58 58L40 49L30 59L20 49L2 58L11 40L1 30L11 20L2 2Z";
const jagged = (fill: string, line: string) => uri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="60" height="60"><path d="${SPIKES}" fill="${fill}" stroke="${line}" stroke-width="2" stroke-linejoin="round"/></svg>`);

/** "Like this," somebody said. In a balloon it is a sentence of its own. */
const spoken = (text: string) => text.replace(/,$/, ".");
/** What a screen reader says before the words. */
const ALOUD: Record<Segment["type"], string> = { DIALOGUE: "", THOUGHT: "thinks: ", WHISPER: "whispers: ", NARRATION: "", SCREAM: "screams: ", SFX: "Sound: ", TEXT: "" };

export function Voice({ segment: { type, content }, lettering, side = "left", tail = true }: { segment: Segment; lettering: Interior["lettering"]; side?: "left" | "right"; tail?: boolean }) {
  const v = lettering[type];
  const style: Vars = { ...face(v.font), "--fill": v.fill, "--voice": v.ink, "--line": v.line };
  if (type === "SFX") return <Sound text={content} style={style} arc={lettering.arc} shadow={lettering.shadow} />;
  if (type === "THOUGHT") style.borderImage = `${cloud(v.fill, v.line)} 20 fill / 1.5em round`;
  if (type === "SCREAM") style.borderImage = `${jagged(v.fill, v.line)} 20 fill / 1.05em round`;
  return (
    <div className={cn("cx-voice", `cx-${type.toLowerCase()}`)} data-side={side} data-caps={(lettering.capitals && type !== "WHISPER") || undefined} style={style}>
      {ALOUD[type] && <span className="sr-only">{ALOUD[type]}</span>}
      {type === "DIALOGUE" ? <span className="sr-only">“</span> : null}
      {type === "DIALOGUE" || type === "THOUGHT" || type === "WHISPER" ? spoken(content) : content}
      {type === "DIALOGUE" ? <span className="sr-only">”</span> : null}
      {tail && (type === "DIALOGUE" || type === "WHISPER") && (
        <svg className="cx-tail" viewBox="0 0 24 18" aria-hidden>
          <path d="M4 0C8 7 7 12 1 17C12 15 19 9 20 0" fill="var(--fill)" stroke="var(--line)" strokeWidth="2" strokeDasharray={type === "WHISPER" ? "3 3" : undefined} strokeLinejoin="round" />
        </svg>
      )}
      {tail && type === "THOUGHT" && <i className="cx-puffs" aria-hidden />}
    </div>
  );
}

/** Drawn across the panel, letter by letter, along a curve. */
function Sound({ text, style, arc, shadow }: { text: string; style: Vars; arc: number; shadow: boolean }) {
  const words = text.toUpperCase().split(/\s+/);
  const long = Math.max(...words.map((w) => w.length));
  return (
    <p className="cx-sfx" data-shadow={shadow || undefined} style={{ ...style, "--size-by": Math.min(1, 7 / Math.max(4, long)) } as Vars}>
      <span className="sr-only">
        {ALOUD.SFX}
        {text}
      </span>
      {words.map((word, w) => (
        <span key={w} aria-hidden className="cx-sfx-word">
          {[...word].map((letter, i) => {
            const at = word.length === 1 ? 0 : (i / (word.length - 1)) * 2 - 1;
            return (
              <span key={i} style={{ rotate: `${(at * arc).toFixed(1)}deg`, translate: `0 ${(at * at * arc * 0.014).toFixed(3)}em`, fontSize: `${(1.18 - Math.abs(at) * 0.18).toFixed(2)}em` }}>
                {letter}
              </span>
            );
          })}
        </span>
      ))}
    </p>
  );
}
