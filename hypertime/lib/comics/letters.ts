/**
 * Type for covers. Every letter is an outline, so a title can be stretched, bent and printed on the server without a font.
 * The outlines come from the forum's own fonts and are 1000 units to the em. Safe in the browser.
 */
export type LetterFont = { space: number; cap: number; kern: Record<string, number>; glyphs: Record<string, [advance: number, outline: string]> };

export const LOGO_FONTS = {
  comic: { name: "Comic", about: "Loud, fast, fun." },
  headline: { name: "Headline", about: "Tall and heavy, like the front page." },
  titan: { name: "Titan", about: "Cut into stone. For gods and queens." },
  brush: { name: "Brush", about: "Painted on a wall, in a hurry." },
  future: { name: "Future", about: "A thousand years from now." },
  gothic: { name: "Cathedral", about: "Rooftops, gargoyles, rain." },
  script: { name: "Romance", about: "Handwritten, and meant." },
  blocky: { name: "Task force", about: "Stencilled on something heavy." },
} as const;
export type LogoFont = keyof typeof LOGO_FONTS;
/** The two that the small words on a cover are set in. */
export type PrintFont = LogoFont | "print" | "caption";
export type Letters = Partial<Record<PrintFont, LetterFont>>;

const plain = (c: string) => c.normalize("NFD").replace(/\p{M}/gu, "");
const glyph = (font: LetterFont, c: string) => font.glyphs[c] ?? font.glyphs[plain(c)] ?? font.glyphs[c.toUpperCase()] ?? null;
/** The letters of a title that no cover font can draw, so that the studio can say so. */
export const undrawable = (font: LetterFont, text: string) => [...new Set([...text].filter((c) => /\S/.test(c) && !glyph(font, c)))];

type Placed = { outline: string; x: number };
/** Sets one line, and says how wide it is. In font units. */
export function setLine(font: LetterFont, text: string, tracking = 0): { letters: Placed[]; width: number } {
  const letters: Placed[] = [];
  let x = 0;
  let before = "";
  for (const c of text) {
    const g = /\s/.test(c) ? null : glyph(font, c);
    if (!g) {
      if (/\s/.test(c)) x += font.space + tracking;
      before = "";
      continue;
    }
    x += font.kern[before + c] ?? 0;
    letters.push({ outline: g[1], x });
    x += g[0] + tracking;
    before = c;
  }
  return { letters, width: Math.max(1, x - (letters.length > 0 ? tracking : 0)) };
}

type Move = (x: number, y: number) => [number, number];
const NUMBERS = /-?\d+(?:\.\d+)?/g;
const PARTS = /([MLQCZ])([^MLQCZ]*)/g;
const r = (n: number) => Math.round(n * 10) / 10;
/** Runs every point of an outline through `move`. Long straight lines are cut up first, so that they can bend. */
export function moveOutline(outline: string, move: Move, bends: boolean): string {
  let out = "";
  let at: [number, number] = [0, 0];
  let from: [number, number] = [0, 0];
  const put = (x: number, y: number) => {
    const [a, b] = move(x, y);
    return `${r(a)} ${r(b)}`;
  };
  const line = (x: number, y: number) => {
    const steps = bends ? Math.min(8, Math.ceil(Math.hypot(x - at[0], y - at[1]) / 120)) : 1;
    for (let i = 1; i <= steps; i++) out += `L${put(at[0] + ((x - at[0]) * i) / steps, at[1] + ((y - at[1]) * i) / steps)}`;
  };
  for (const [, op, rest] of outline.matchAll(PARTS)) {
    const n = (rest.match(NUMBERS) ?? []).map(Number);
    if (op === "Z") {
      if (bends && (at[0] !== from[0] || at[1] !== from[1])) line(...from);
      out += "Z";
      at = from;
      continue;
    }
    const end: [number, number] = [n[n.length - 2], n[n.length - 1]];
    if (op === "M") {
      out += `M${put(...end)}`;
      from = end;
    } else if (op === "L") line(...end);
    else {
      const points: string[] = [];
      for (let i = 0; i < n.length; i += 2) points.push(put(n[i], n[i + 1]));
      out += op + points.join(" ");
    }
    at = end;
  }
  return out;
}

export type TextAt = { x: number; y: number; size: number; align?: "left" | "middle" | "right"; tracking?: number; /** Never wider than this: it is set smaller instead. */ fit?: number };
/** A line of small print. `size` is the height of a capital, and `y` is the line the letters stand on. */
export function textPath(font: LetterFont, text: string, at: TextAt): { d: string; width: number; size: number } {
  const { letters, width } = setLine(font, text, at.tracking ?? 0);
  const scale = Math.min(at.size / font.cap, at.fit ? at.fit / width : Infinity);
  const left = at.x - (at.align === "middle" ? (width * scale) / 2 : at.align === "right" ? width * scale : 0);
  return { d: letters.map((l) => moveOutline(l.outline, (x, y) => [left + (l.x + x) * scale, at.y - y * scale], false)).join(""), width: width * scale, size: scale * font.cap };
}

/** Words around a circle, clockwise, with `angle` in the middle of them. 0 is the top. `inside` turns them to be read from below. */
export function ringPath(font: LetterFont, text: string, at: { cx: number; cy: number; radius: number; size: number; angle?: number; tracking?: number; inside?: boolean }): string {
  const { letters, width } = setLine(font, text, at.tracking ?? 0);
  const scale = at.size / font.cap;
  const way = at.inside ? -1 : 1;
  const middle = ((at.angle ?? 0) * Math.PI) / 180;
  return letters
    .map((l) =>
      moveOutline(
        l.outline,
        (x, y) => {
          const turn = middle + (way * ((l.x + x - width / 2) * scale)) / at.radius;
          const reach = at.radius + way * y * scale;
          return [at.cx + reach * Math.sin(turn), at.cy - reach * Math.cos(turn)];
        },
        true,
      ),
    )
    .join("");
}

/** Breaks small print into lines that fit. */
export function wrap(font: LetterFont, text: string, size: number, width: number, most = 4): string[] {
  const units = (width * font.cap) / size;
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && setLine(font, `${last} ${word}`).width <= units) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  if (lines.length > most) {
    lines.length = most;
    lines[most - 1] = `${lines[most - 1].replace(/[\s.,;:]+$/, "")}…`;
  }
  return lines;
}

// ---- Title logos

export const WARPS = {
  none: { name: "Straight" },
  arch: { name: "Arch" },
  bulge: { name: "Bulge" },
  swoop: { name: "Swoop" },
  rise: { name: "Rise" },
  grow: { name: "Perspective" },
  slant: { name: "Slant" },
  wave: { name: "Wave" },
} as const;
export type Warp = keyof typeof WARPS;

const SMALL = /^(a|an|and|at|by|for|from|in|of|on|or|the|to|vs\.?|versus|with)$/i;
/** Where to break a title that its writer left on one line: two or three lines of about the same length, and never a lonely “of” in the middle of one. */
export function breakTitle(font: LetterFont, title: string): string[] {
  const words = title.trim().split(/\s+/);
  if (words.length === 1) return words;
  const wide = (line: string) => setLine(font, line).width;
  let best: { lines: string[]; score: number } | null = null;
  const tryWith = (lines: string[]) => {
    const widths = lines.map(wide);
    const most = Math.max(...widths);
    // Every line is drawn as wide as the longest one, so the whole is this much wider than it is tall.
    const tall = widths.reduce((sum, w) => sum + Math.min((most / w) * font.cap, font.cap * 2.2), 0) * 1.12;
    const shape = most / tall;
    const uneven = widths.reduce((sum, w, i) => sum + (SMALL.test(lines[i]) ? 0.1 : (most - w) / most), 0) / lines.length;
    const loose = lines.filter((l) => SMALL.test(l.split(" ").at(-1)!)).length;
    const score = Math.abs(Math.log(shape / 2.3)) + uneven * 0.5 + loose * 0.35;
    if (!best || score < best.score) best = { lines, score };
  };
  tryWith([words.join(" ")]);
  for (let i = 1; i < words.length; i++) {
    tryWith([words.slice(0, i).join(" "), words.slice(i).join(" ")]);
    for (let j = i + 1; j < words.length; j++) tryWith([words.slice(0, i).join(" "), words.slice(i, j).join(" "), words.slice(j).join(" ")]);
  }
  return best!.lines;
}

export type LogoShape = { d: string; width: number; height: number };
/**
 * A title as one shape, `width` wide. Every line is stretched to the full width, except for a little “the” or “of”, which stays
 * little. Then the whole block is bent.
 */
export function logoPath(font: LetterFont, lines: string[], options: { width: number; warp: Warp; bend: number; tallest?: number }): LogoShape {
  const { width, warp } = options;
  const bend = options.bend / 100;
  const set = lines.filter((l) => l.trim()).map((l) => ({ text: l, small: lines.length > 1 && SMALL.test(l.trim()), ...setLine(font, l.trim(), 0) }));
  if (set.length === 0) return { d: "", width, height: 0 };
  const big = set.filter((l) => !l.small);
  const usual = Math.min(...(big.length > 0 ? big : set).map((l) => (width / l.width) * font.cap));
  const rows = set.map((l) => {
    const height = l.small ? usual * 0.42 : Math.min((width / l.width) * font.cap, usual * 1.9, options.tallest ?? Infinity);
    // A line that would be too tall is made a little wider than its letters are, before it is left short.
    const natural = (l.width * height) / font.cap;
    return { ...l, height, stretch: l.small ? 1 : Math.min(1.35, width / natural) };
  });
  const gap = usual * 0.13;
  const height = rows.reduce((sum, l) => sum + l.height, 0) + gap * (rows.length - 1);
  const k = height * 0.55 * bend;
  const edge: Record<Warp, (u: number, v: number) => [dx: number, dy: number]> = {
    none: () => [0, 0],
    arch: (u) => [0, k * (2 * u - 1) ** 2],
    bulge: (u, v) => [0, -(1 - (2 * u - 1) ** 2) * k * (1 - 2 * v) * 0.6],
    swoop: (u, v) => [0, -(1 - (2 * u - 1) ** 2) * k * v * 0.9],
    rise: (u) => [0, (1 - u) * k * 1.1],
    grow: (u, v) => [0, (1 - u) * height * 0.62 * bend * (1 - v) - (1 - u) * height * 0.2 * bend * v],
    slant: (_, v) => [(1 - v) * width * 0.16 * bend, 0],
    wave: (u) => [0, Math.sin(u * Math.PI * 2) * k * 0.4],
  };
  let [top, bottom, left, right] = [Infinity, -Infinity, Infinity, -Infinity];
  const at = (x: number, y: number): [number, number] => {
    const [dx, dy] = edge[warp](x / width, y / height);
    const point: [number, number] = [x + dx, y + dy];
    top = Math.min(top, point[1]);
    bottom = Math.max(bottom, point[1]);
    left = Math.min(left, point[0]);
    right = Math.max(right, point[0]);
    return point;
  };
  let y = 0;
  const make = (move: Move) => {
    y = 0;
    return rows
      .map((l) => {
        const [sy, sx] = [l.height / font.cap, (l.height / font.cap) * l.stretch];
        const start = (width - l.width * sx) / 2;
        const base = (y += l.height);
        y += gap;
        return l.letters.map((g) => moveOutline(g.outline, (gx, gy) => move(start + (g.x + gx) * sx, base - gy * sy), warp !== "none")).join("");
      })
      .join("");
  };
  make(at);
  // Bending can push it outside the box it was given, so it is brought back to the asked width, starting at 0, 0.
  const fit = width / (right - left);
  const [x0, y0] = [left, top];
  const d = make((x, y) => {
    const [dx, dy] = edge[warp](x / width, y / height);
    return [(x + dx - x0) * fit, (y + dy - y0) * fit];
  });
  return { d, width, height: (bottom - top) * fit };
}
