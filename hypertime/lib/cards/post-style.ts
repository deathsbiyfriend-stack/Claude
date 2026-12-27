import { contrast, luminance, mix, nudge, READABLE } from "../accent";
import { fontOf, type FontKey } from "../fonts";
import type { Design } from "./design";
import { changedWords, DEFAULT_POST, POST_SIZES, SPACINGS, VEILS, type PostLook } from "./post-look";

/** What the box is painted with, once "match the card" has been worked out. Null leaves it the way the forum draws it. */
export type PostPaint = Pick<PostLook, "paper" | "paper2" | "ink" | "accent" | "accent2" | "glow" | "fill" | "texture" | "textureStrength" | "picture" | "place" | "veil" | "ring" | "ringWidth" | "corners">;

const RING_OF: Record<Design["edge"], PostLook["ring"]> = { none: "none", line: "line", double: "double", dashed: "dashed", gradient: "gradient", glow: "glow" };
/** The card's lettering as a font to write in, for headings. */
const FONT_OF: Partial<Record<Design["lettering"], FontKey>> = { story: "book", comic: "splash", future: "future", monument: "monument", typewriter: "typewriter", marker: "marker", gothic: "gothic", horror: "horror", pixel: "pixel" };

export function paintOf(d: Design): PostPaint | null {
  const { post } = d;
  if (post.mode === "plain") return null;
  if (post.mode === "own") return post;
  const { paper, paper2, ink, accent, accent2, glow, fill, texture, textureStrength, corners } = d;
  return { paper, paper2, ink, accent, accent2, glow, fill, texture, textureStrength, corners, picture: DEFAULT_POST.picture, place: "behind", veil: "medium", ring: RING_OF[d.edge], ringWidth: "medium" };
}

/** How strong a texture is behind writing. Less than on a card, because this is read for longer. app/posts.css uses the same numbers. */
export const TINT: Record<Design["textureStrength"], number> = { soft: 0.07, normal: 0.13, strong: 0.21 };
/** How much of a picture shows through. */
export const SHOWS: Record<keyof typeof VEILS, number> = { light: 0.34, medium: 0.2, heavy: 0.11 };
const SCALE: Record<keyof typeof POST_SIZES, number> = { small: 0.92, normal: 1, big: 1.14 };
const LEADING: Record<keyof typeof SPACINGS, number> = { tight: 1.5, normal: 1.72, airy: 2 };

/** Every colour that can end up behind a word: both ends of the background, the lines of a texture, and the brightest and darkest parts of a picture. */
function behind({ paper, paper2, fill, accent, texture, textureStrength, picture, veil }: PostPaint) {
  const papers = fill === "solid" ? [paper] : [paper, paper2];
  const pictured = picture.picture ? papers.flatMap((p) => [mix(p, "#ffffff", SHOWS[veil]), mix(p, "#000000", SHOWS[veil])]) : papers;
  return texture === "none" ? pictured : [...pictured, ...pictured.map((p) => mix(p, accent, TINT[textureStrength]))];
}

const ENOUGH = READABLE + 0.1;
/**
 * The same paint with writing that can be read on all of it. Their own text colour moves as little as it takes,
 * and only when that is not enough does the background move too. `moved` says whether anything had to.
 */
export function readable(paint: PostPaint) {
  const worst = (ink: string, surfaces: string[]) => Math.min(...surfaces.map((s) => contrast(ink, s)));
  const first = behind(paint);
  const dark = worst("#ffffff", first) >= worst("#000000", first);
  const [towards, away] = dark ? ["#ffffff", "#000000"] : ["#000000", "#ffffff"];
  let next = paint;
  for (let step = 0; ; step++) {
    const surfaces = behind(next);
    const ink = nudge(paint.ink, towards, surfaces, ENOUGH);
    if (worst(ink, surfaces) >= READABLE || step === 20) return { paint: { ...next, ink }, surfaces, dark, towards, away, moved: step > 0 || worst(paint.ink, surfaces) < READABLE };
    next = { ...paint, paper: mix(paint.paper, away, (step + 1) / 20), paper2: mix(paint.paper2, away, (step + 1) / 20) };
  }
}

/** The darkest and lightest that a colour picked for single words may be in here, as lightness in OKLCH. */
function inkRange(surfaces: string[], dark: boolean): [string, string] {
  const light = surfaces.map(luminance);
  // A blue looks darker than a grey of the same lightness, so this leaves more room than 4.5 would.
  const at = dark ? 6 * (Math.max(...light) + 0.05) - 0.05 : (Math.min(...light) + 0.05) / 5.4 - 0.05;
  const l = Math.min(1, Math.cbrt(Math.max(0, at))).toFixed(3);
  return dark ? [l, "1"] : ["0", l];
}

const NIGHT = { crimson: "#ff8494", good: "#58dc93" };
const DAY = { crimson: "#b8142e", good: "#0b6e39" };
export type Vars = Record<`--${string}`, string>;

/** Everything app/posts.css draws the box with, and the forum's own colours, so that buttons, links and notes inside it match. */
function paintVars(paint: PostPaint): { vars: Vars; dark: boolean } {
  const { paint: p, surfaces, dark, towards, away } = readable(paint);
  const words = (color: string) => nudge(color, towards, surfaces, ENOUGH);
  const tone = dark ? NIGHT : DAY;
  const accent = words(p.accent);
  const [low, high] = inkRange(surfaces, dark);
  const wash = (share: number) => `color-mix(in oklab, ${p.ink} ${share}%, transparent)`;
  const shade = `color-mix(in oklab, ${away} ${dark ? 28 : 45}%, transparent)`;
  return {
    dark,
    vars: {
      "--c-paper": p.paper,
      "--c-paper2": p.fill === "solid" ? p.paper : p.paper2,
      "--c-accent": p.accent,
      "--c-second": p.accent2,
      "--c-glow": p.glow,
      "--foreground": p.ink,
      "--card": p.paper,
      "--card-foreground": p.ink,
      "--field": p.paper,
      "--well": shade,
      "--muted": shade,
      "--muted-foreground": words(mix(p.ink, p.paper, 0.28)),
      "--accent": wash(14),
      "--accent-foreground": p.ink,
      "--border": wash(24),
      "--input": wash(45),
      "--ring": accent,
      "--link": accent,
      "--gold": p.accent,
      "--on-gold": contrast("#0b1437", p.accent) >= contrast("#ffffff", p.accent) ? "#0b1437" : "#ffffff",
      "--gold-ink": accent,
      "--crimson-ink": words(tone.crimson),
      "--destructive": words(tone.crimson),
      "--good": words(tone.good),
      "--ink-low": low,
      "--ink-high": high,
    },
  };
}

/** How the words are set. Only what differs from the forum's own way is in here. */
function wordVars(d: Design): Vars {
  const { post } = d;
  const vars: Vars = {};
  const font = fontOf(post.font)!;
  if (post.font !== DEFAULT_POST.font) vars["--story-font"] = font.css;
  const face = font.scale ?? 1;
  // A single word in another font works its size out from this one's.
  if (face !== 1) vars["--face"] = String(face);
  const scale = face * SCALE[post.size];
  if (scale !== 1) vars["--story-scale"] = scale.toFixed(3);
  if (post.spacing !== "normal") vars["--story-leading"] = String(LEADING[post.spacing]);
  if (post.side !== "left") vars["--story-side"] = post.side;
  const own = post.headFont !== DEFAULT_POST.headFont ? post.headFont : post.mode === "card" ? FONT_OF[d.lettering] : undefined;
  const head = fontOf(own);
  if (head) {
    vars["--head-font"] = head.css;
    vars["--head-weight"] = head.bold ? "700" : "400";
    if (head.scale) vars["--head-scale"] = String(head.scale);
  }
  if (post.headColor) vars["--head-color"] = "var(--gold-ink)";
  return vars;
}

/** A big first letter hangs at the left edge, so it only fits writing that begins there. */
export const startsLeft = (p: PostLook) => p.side === "left" || p.side === "justify";

export type PostStyle = { paint: PostPaint | null; dark: boolean; vars: Vars; dropCap: boolean };
/** The finished look of a box, or null when there is nothing to do. */
export function postStyle(d: Design): PostStyle | null {
  const paint = paintOf(d);
  if (!paint && !changedWords(d.post)) return null;
  const { vars, dark } = paint ? paintVars(paint) : { vars: {}, dark: true };
  return { paint, dark, vars: { ...vars, ...wordVars(d) }, dropCap: d.post.dropCap && startsLeft(d.post) };
}
