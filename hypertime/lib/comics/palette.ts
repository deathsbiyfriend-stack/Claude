import { contrast, mix } from "../accent";
import type { CoverDesign } from "./cover-design";

/** Colours for a cover, taken from the picture on it. Safe in the browser. */
type RGB = [number, number, number];
const hex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const apart = (a: RGB, b: RGB) => Math.hypot((a[0] - b[0]) * 0.8, a[1] - b[1], (a[2] - b[2]) * 0.7);
/** Grey is everywhere in a picture. A colour that is really a colour counts for more. */
const vivid = ([r, g, b]: RGB) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;

/** The colours that say the most about a picture: `pixels` as a canvas gives them, four numbers each. */
export function paletteOf(pixels: ArrayLike<number>, most = 6): string[] {
  const boxes = new Map<number, { sum: RGB; count: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const key = ((pixels[i] >> 5) << 6) | ((pixels[i + 1] >> 5) << 3) | (pixels[i + 2] >> 5);
    const box = boxes.get(key) ?? { sum: [0, 0, 0] as RGB, count: 0 };
    for (const c of [0, 1, 2] as const) box.sum[c] += pixels[i + c];
    box.count++;
    boxes.set(key, box);
  }
  const all = [...boxes.values()].map(({ sum, count }) => ({ color: sum.map((v) => v / count) as RGB, count })).sort((a, b) => b.count * (0.12 + vivid(b.color)) - a.count * (0.12 + vivid(a.color)));
  const out: RGB[] = [];
  for (const { color } of all) if (out.length < most && out.every((o) => apart(o, color) > 52)) out.push(color);
  return out.map(hex);
}

/** The whole cover in the colours of its picture, with a title that can still be read on it. */
export function matchArt(design: CoverDesign, palette: string[]): CoverDesign {
  if (palette.length === 0) return design;
  const byLight = [...palette].sort((a, b) => contrast(a, "#000000") - contrast(b, "#000000"));
  let dark = mix(byLight[0], "#000000", 0.35);
  for (let i = 0; i < 8 && contrast(dark, "#ffffff") < 10; i++) dark = mix(dark, "#000000", 0.35);
  const pop = [...palette].sort((a, b) => vividOf(b) * contrast(b, dark) - vividOf(a) * contrast(a, dark))[0];
  const light = byLight.at(-1)!;
  const lift = (c: string) => {
    let out = c;
    for (let i = 0; i < 8 && contrast(out, dark) < 4.5; i++) out = mix(out, "#ffffff", 0.2);
    return out;
  };
  const fill = lift(pop);
  return {
    ...design,
    backdrop: { ...design.backdrop, from: byLight[0], to: byLight[Math.min(2, byLight.length - 1)] },
    effects: { ...design.effects, washColor: byLight[Math.floor(byLight.length / 2)] },
    logo: { ...design.logo, fill, to: lift(light === pop ? mix(pop, "#ffffff", 0.45) : light), stroke: dark, shadow: mix(dark, pop, 0.25) },
    teaser: { ...design.teaser, fill, ink: dark },
    border: { ...design.border, color: dark },
  };
}
const vividOf = (h: string) => vivid([1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16)) as RGB) + 0.08;
