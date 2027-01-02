import { boxOf, type Box, type Spot } from "./shapes";

/**
 * What the maps are drawn from. A world says what is where, and never in which colour: that is up to the skin, which gives
 * every tone a colour of its own. See components/atlas/skins.ts and paint.ts.
 */
export type Tone =
  | "land" | "mainland" | "high" | "snow" | "sand" | "rock" | "wood" | "park" | "water" | "deep" | "shelf"
  | "urban" | "street" | "avenue" | "building" | "bridge" | "tunnel" | "path" | "hull" | "panel" | "deck" | "ice" | "crystal"
  | "glow" | "fire" | "gold" | "night" | "ink" | "faint" | "void" | "marble" | "coral" | "dome" | "white" | "red";

export type Layer = Kinds & { /** Only drawn where no picture of the ground shows. */ bare?: boolean };
type Kinds =
  /** A shape filled with a tone. `shore` draws the shallows around it, `edge` a line along it. */
  | { kind: "fill"; rings: Spot[][]; tone: Tone; shore?: boolean; edge?: Tone; edgeWidth?: number; alpha?: number; soft?: number }
  | { kind: "line"; points: Spot[]; width: number; tone: Tone; dash?: number[]; casing?: Tone; alpha?: number; closed?: boolean }
  | { kind: "circle"; at: Spot; r: number; tone: Tone; width?: number; alpha?: number; dash?: number[] }
  /** Light that fades towards its edge. */
  | { kind: "light"; at: Spot; r: number; tone: Tone; alpha?: number }
  /** A district: streets in a grid, and houses between them once somebody looks closely. `tall` is how high they get, from 0 to 1. */
  | { kind: "city"; area: Spot[]; angle: number; block: [number, number]; seed: number; tall: number; gaps?: Spot[][]; tone?: Tone }
  | { kind: "scatter"; area: Spot[]; what: "tree" | "pine" | "peak" | "dune" | "crystal" | "house" | "coral" | "kelp" | "bubble"; step: number; seed: number; size: number; gaps?: Spot[][] }
  | { kind: "stars"; seed: number; count: number; gaps?: { at: Spot; r: number; /** How high the gap is, if it is not round. */ ry?: number }[] }
  /** A photograph of the ground, as large as `at` says. It only shows inside of the rings. How much of it, and of what colour, is up to the skin. */
  | { kind: "picture"; src: string; at: Box; inside: Spot[][] }
  /** What makes a flat disc round: shade around its edge, and light beyond it. `air` is how far that reaches. */
  | { kind: "globe"; at: Spot; r: number; ry?: number; tone: Tone; air: number }
  | { kind: "name"; text: string; at: Spot; size: number; tone: Tone; turn?: number; wide?: number; from?: number; serif?: boolean };

export type Alive =
  /** Small things that move, on top of the drawing. None of them says anything that is not written somewhere too. */
  | { kind: "pulse"; at: Spot; r: number; tone: Tone }
  | { kind: "flow"; points: Spot[]; width: number; tone: Tone }
  | { kind: "orbit"; at: Spot; rx: number; ry: number; seconds: number; r: number; tone: Tone }
  | { kind: "beam"; at: Spot; to: Spot; tone: Tone };

export type Ground = "sea" | "space" | "abyss" | "icefield" | "void";
export type Art = { ground: Ground; layers: Layer[]; alive?: Alive[]; /** The land goes on past the edge of the map and disappears there. */ haze?: boolean };

/** The same numbers every time, so that every visitor sees the same coast. */
export function dice(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const round = (n: number) => Math.round(n);

/** A few corners become a coast: every stretch gets a bend, and every bend gets smaller ones. */
export function coast(points: Spot[], seed: number, rough = 0.13, passes = 2, open = false): Spot[] {
  const roll = dice(seed);
  let ring = points;
  for (let pass = 0; pass < passes; pass++)
    ring = ring.flatMap((a, i): Spot[] => {
      if (open && i === ring.length - 1) return [a];
      const b = ring[(i + 1) % ring.length];
      const off = (roll() - 0.5) * 2 * rough;
      return [a, [(a[0] + b[0]) / 2 - (b[1] - a[1]) * off, (a[1] + b[1]) / 2 + (b[0] - a[0]) * off]];
    });
  return ring.map(([x, y]) => [round(x), round(y)]);
}
/** Whatever reaches the edge of a map goes on for a while behind it, so that a wide screen does not show where it was cut. */
export const beyond = (points: Spot[], width: number, height: number, far = 900, near = 0): Spot[] =>
  points.map(([x, y]) => [x <= near ? x - far : x >= width - near ? x + far : x, y <= near ? y - far : y >= height - near ? y + far : y]);
/** Rounds the corners off. */
export function soft(points: Spot[], passes = 2, open = false): Spot[] {
  let ring = points;
  for (let pass = 0; pass < passes; pass++) {
    const next = ring.flatMap((a, i): Spot[] => {
      if (open && i === ring.length - 1) return [];
      const b = ring[(i + 1) % ring.length];
      return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]];
    });
    ring = open ? [ring[0], ...next, ring[ring.length - 1]] : next;
  }
  return ring.map(([x, y]) => [round(x), round(y)]);
}
export const ellipse = (cx: number, cy: number, rx: number, ry = rx, n = 48, from = 0, to = 360): Spot[] =>
  Array.from({ length: n }, (_, i) => {
    const a = ((from + ((to - from) * i) / (to - from === 360 ? n : n - 1)) * Math.PI) / 180;
    return [round(cx + rx * Math.cos(a)), round(cy + ry * Math.sin(a))];
  });
/** A slice of a ring, from one angle to another. Nought points east, and it goes round clockwise. */
export const slice = (cx: number, cy: number, r1: number, r2: number, from: number, to: number, n = 16): Spot[] => [...ellipse(cx, cy, r2, r2, n, from, to), ...ellipse(cx, cy, r1, r1, n, from, to).reverse()];
export const box = (cx: number, cy: number, w: number, h: number, turn = 0): Spot[] => {
  const a = (turn * Math.PI) / 180;
  return ([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] as Spot[]).map(([x, y]) => [round(cx + x * Math.cos(a) - y * Math.sin(a)), round(cy + x * Math.sin(a) + y * Math.cos(a))]);
};
/** Points that belong to whichever of these seeds is closest: an island divided among its districts. */
export function divide(ring: Spot[], seeds: Spot[]): Spot[][] {
  return seeds.map((s, me) => {
    let cell = ring;
    seeds.forEach((o, other) => {
      if (other === me) return;
      const [nx, ny] = [o[0] - s[0], o[1] - s[1]];
      const edge = (nx * (s[0] + o[0]) + ny * (s[1] + o[1])) / 2;
      const side = ([x, y]: Spot) => nx * x + ny * y - edge;
      cell = cell.flatMap((a, i): Spot[] => {
        const b = cell[(i + 1) % cell.length];
        const [da, db] = [side(a), side(b)];
        const cut: Spot = [a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)];
        return da <= 0 ? (db <= 0 ? [a] : [a, cut]) : db <= 0 ? [cut] : [];
      });
    });
    return cell.map(([x, y]) => [round(x), round(y)]);
  });
}
/** Takes away the corners that hardly matter, for shapes that are kept in the database. */
export function lighter(ring: Spot[], least = 12): Spot[] {
  const p = ring.filter(([x, y], i) => i === 0 || x !== ring[i - 1][0] || y !== ring[i - 1][1]);
  for (;;) {
    let [best, at] = [Infinity, -1];
    for (let i = 0; i < p.length; i++) {
      const [a, b, c] = [p[(i + p.length - 1) % p.length], p[i], p[(i + 1) % p.length]];
      const size = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
      if (size < best) [best, at] = [size, i];
    }
    if (best > least || p.length <= 4) return p;
    p.splice(at, 1);
  }
}
export const frameOf = (rings: Spot[][]) => boxOf(rings.flat());
