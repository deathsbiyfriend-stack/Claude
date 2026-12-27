import { mix } from "../accent";
import { type ColorKey, CORNERS, EDGES, EFFECTS, FILLS, LETTERINGS, madeLegible, STATS, type Design } from "./design";
import { FONTS, mayUse } from "../fonts";
import { mayWear, PIECES, type Part, type TextureKey } from "./catalog";
import { colorsOf, PALETTES } from "./palettes";
import { RING_WIDTHS, RINGS, type PostLook } from "./post-look";

type Hsl = { h: number; s: number; l: number };
function toHsl(r: number, g: number, b: number): Hsl {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const [high, low] = [Math.max(x, y, z), Math.min(x, y, z)];
  const [l, d] = [(high + low) / 2, high - low];
  if (d === 0) return { h: 0, s: 0, l };
  const h = high === x ? ((y - z) / d + 6) % 6 : high === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)), l };
}
function toHex({ h, s, l }: Hsl) {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
const between = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const apart = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/**
 * Six colours taken from a picture's own pixels (red, green, blue and alpha, one after another). The hue there
 * is most of leads, the strongest one that is clearly different comes second, and the background is a dark version of the first.
 */
export function paletteFrom(pixels: ArrayLike<number>): Record<ColorKey, string> {
  const hues = Array.from({ length: 24 }, () => ({ weight: 0, s: 0, l: 0, sin: 0, cos: 0 }));
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const c = toHsl(pixels[i], pixels[i + 1], pixels[i + 2]);
    // Greys, near blacks and near whites say nothing about colour.
    const weight = c.s * (1 - Math.abs(2 * c.l - 1));
    if (weight < 0.08) continue;
    const bin = hues[Math.floor(c.h / 15) % 24];
    bin.weight += weight;
    bin.s += c.s * weight;
    bin.l += c.l * weight;
    bin.sin += Math.sin((c.h * Math.PI) / 180) * weight;
    bin.cos += Math.cos((c.h * Math.PI) / 180) * weight;
  }
  const found = hues
    .filter((b) => b.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .map((b) => ({ h: ((Math.atan2(b.sin, b.cos) * 180) / Math.PI + 360) % 360, s: b.s / b.weight, l: b.l / b.weight }));
  const first = found[0] ?? { h: 220, s: 0.08, l: 0.6 };
  const second = found.find((c) => apart(c.h, first.h) >= 40) ?? { ...first, h: (first.h + 30) % 360 };
  const strong = (c: Hsl, l: number): Hsl => ({ h: c.h, s: found.length ? between(c.s * 1.25, 0.5, 0.95) : c.s, l });
  const paper = toHex({ h: first.h, s: between(first.s, 0.06, 0.55), l: 0.11 });
  return madeLegible({
    accent: toHex(strong(first, between(first.l, 0.5, 0.62))),
    accent2: toHex(strong(second, between(second.l, 0.42, 0.62))),
    glow: toHex(strong(first, 0.72)),
    ink: toHex({ h: first.h, s: 0.35, l: 0.95 }),
    paper,
    paper2: mix(paper, "#000000", 0.5),
    fill: "fade" as const,
  });
}

/** A new look at random, made only of what this player can wear. Pictures and words stay as they are. */
export function shuffled(design: Design, owned: ReadonlySet<string>, rankOrder: number, random: () => number = Math.random): Design {
  const one = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const key = <T extends object>(options: T) => one(Object.keys(options) as (keyof T & string)[]);
  const piece = (part: Part) => one(PIECES.filter((p) => p.part === part && mayWear(p, owned, rankOrder))).key;
  return {
    ...design,
    ...colorsOf(one(PALETTES)),
    fill: key(FILLS),
    frame: piece("frame") as Design["frame"],
    aura: piece("aura") as Design["aura"],
    texture: piece("texture") as Design["texture"],
    plate: piece("plate") as Design["plate"],
    lettering: key(LETTERINGS),
    effect: key(EFFECTS),
    corners: key(CORNERS),
    edge: key(EDGES),
    stats: one((Object.keys(STATS) as Design["stats"][]).filter((s) => s !== "none")),
    align: one(["left", "center"] as const),
  };
}

/** The same for the box around their posts. The font for the body stays, because a whole post has to be read in it. */
export function shuffledPost(post: PostLook, owned: ReadonlySet<string>, rankOrder: number, random: () => number = Math.random): PostLook {
  const one = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const key = <T extends object>(options: T) => one(Object.keys(options) as (keyof T & string)[]);
  return {
    ...post,
    mode: "own",
    ...colorsOf(one(PALETTES)),
    fill: key(FILLS),
    texture: random() < 0.5 ? "none" : (one(PIECES.filter((p) => p.part === "texture" && mayWear(p, owned, rankOrder))).key as TextureKey),
    ring: key(RINGS),
    ringWidth: key(RING_WIDTHS),
    corners: key(CORNERS),
    headFont: one(FONTS.filter((f) => mayUse(f, owned))).key,
    headColor: random() < 0.5,
  };
}
