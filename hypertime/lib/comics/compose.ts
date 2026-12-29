import type { Segment } from "./lettering";
import { GRIDS, GUTTERS, SHAPES, type Grid, type Interior, type Shape } from "./interior";

/**
 * Puts a comic together: which page comes when, and which words go in which panel. The studio, the reader, reading orders
 * and trade paperbacks all use this, so a page looks the same wherever it is read. Safe in the browser.
 */
export type Speaker = { id: string | null; name: string; /** Their portrait first, and then the pictures of their card. */ pictures: string[]; color: string | null };
/** One post. Each paragraph is a list of pieces, from lettering.ts. */
export type Scene = { id: string; speaker: Speaker | null; paragraphs: Segment[][] };

export type Panel = {
  key: string;
  speaker: Speaker | null;
  segments: Segment[];
  /** The first panel of a post, which shows who is speaking. */
  opens: boolean;
  /** How far into the issue it starts, from 0 to 1. That is what a bookmark remembers. */
  at: number;
  /** Nothing is written here: it is there to finish the page. */
  quiet: boolean;
  /** Picks a backdrop and a camera angle, always the same ones. */
  seed: number;
};
export type PanelPage = { panels: Panel[]; grid: Grid; shape: Shape };

/** How far the edge of the page is from the panels, in hundredths of the page's width. */
export const MARGIN = 3.6;
/** Room inside a panel around the words, on the same scale. */
export const INSET = 1.7;

/** Where the panels of a page sit, in hundredths of its width, and how much writing fits in each. */
export function layout(shape: Shape, grid: Grid, gutter: Interior["page"]["gutter"]) {
  const { ratio, wide, text } = SHAPES[shape];
  const g = GRIDS[grid];
  const { cols, rows, cells } = (wide && g.wide) || g.tall;
  const gap = GUTTERS[gutter].size * (wide ? 0.62 : 1);
  const margin = wide ? MARGIN * 0.62 : MARGIN;
  const height = 100 / ratio;
  const cell = { w: (100 - 2 * margin - gap * (cols - 1)) / cols, h: (height - 2 * margin - gap * (rows - 1)) / rows };
  const boxes = cells.map(([col, row, w, h]) => {
    const box = { x: margin + col * (cell.w + gap), y: margin + row * (cell.h + gap), w: w * cell.w + (w - 1) * gap, h: h * cell.h + (h - 1) * gap };
    const letters = (box.w - 2 * INSET) / (text * 0.52);
    const lines = (box.h - 2 * INSET) / (text * 1.3);
    // A panel is never more than about two thirds words, or there is nothing left to look at.
    return { ...box, room: g.flows ? 420 : Math.max(60, Math.floor(letters * lines * 0.62)) };
  });
  return { boxes, height, margin, gap, flows: !!g.flows };
}

/** What a piece takes up, counted in letters of plain text. Balloons are narrower than captions, and have a tail. */
const COST: Record<Segment["type"], (letters: number) => number> = {
  TEXT: (n) => n + 26,
  NARRATION: (n) => n * 1.05 + 28,
  DIALOGUE: (n) => n * 1.22 + 40,
  THOUGHT: (n) => n * 1.25 + 46,
  WHISPER: (n) => n * 1.2 + 38,
  SCREAM: (n) => n * 2.1 + 60,
  SFX: (n) => Math.max(70, n * 9),
};
export const cost = (s: Segment) => COST[s.type](s.content.length);

const SENTENCE = /[^.!?…]+(?:[.!?…]+["”»’')\]]*|$)\s*/g;
/** Cuts one piece at the end of a sentence, or at a space if a sentence is longer than the panel. */
export function splitSegment(s: Segment, room: number): [Segment, Segment | null] {
  if (cost(s) <= room || s.type === "SFX") return [s, null];
  const most = Math.max(24, Math.floor(s.content.length * (room / cost(s))) - 6);
  let end = 0;
  for (const m of s.content.matchAll(SENTENCE)) {
    if (m.index + m[0].trimEnd().length > most) break;
    end = m.index + m[0].length;
  }
  // The first sentence does not fit by itself, or almost nothing would be left on this side.
  if (end < most * 0.35) {
    const space = s.content.lastIndexOf(" ", most);
    end = space > most * 0.4 ? space + 1 : most;
  }
  const [a, b] = [s.content.slice(0, end).trim(), s.content.slice(end).trim()];
  return b ? [{ ...s, content: a }, { ...s, content: b }] : [s, null];
}

const seedOf = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Fills panel after panel, in the order things were written. A new post always opens a new panel. */
export function fillPages(scenes: Scene[], interior: Pick<Interior, "page">, override: { grid?: Grid | null; shape?: Shape | null } = {}): PanelPage[] {
  const grid = override.grid ?? interior.page.grid;
  const shape = override.shape ?? interior.page.shape;
  const { boxes, flows } = layout(shape, grid, interior.page.gutter);
  const total = Math.max(1, scenes.reduce((sum, s) => sum + s.paragraphs.flat().reduce((n, p) => n + p.content.length, 0), 0));
  const panels: Panel[] = [];
  let told = 0;
  const room = () => boxes[panels.length % boxes.length].room;

  for (const scene of scenes) {
    const queue = scene.paragraphs.map((p) => [...p]).filter((p) => p.length > 0);
    if (queue.length === 0) continue;
    let now: Segment[] = [];
    let used = 0;
    let part = 0;
    const close = () => {
      if (now.length === 0) return;
      const key = `${scene.id}-${part}`;
      panels.push({ key, speaker: scene.speaker, segments: now, opens: part === 0, at: told / total, quiet: false, seed: seedOf(key) });
      told += now.reduce((n, s) => n + s.content.length, 0);
      now = [];
      used = 0;
      part += 1;
    };
    for (const paragraph of queue) {
      const whole = paragraph.reduce((n, s) => n + cost(s), 0);
      // A new paragraph goes along if it fits. If it would fit in a panel of its own, it gets one.
      if (used > 0 && used + whole > room()) {
        const next = boxes[(panels.length + 1) % boxes.length].room;
        if (whole <= next || used > room() * 0.45) close();
      }
      const rest = [...paragraph];
      while (rest.length > 0) {
        const left = room() - used;
        const piece = rest.shift()!;
        if (cost(piece) <= left) {
          now.push(piece);
          used += cost(piece);
        } else if (used > 0 && (left < room() * 0.4 || cost(piece) <= boxes[(panels.length + 1) % boxes.length].room)) {
          rest.unshift(piece);
          close();
        } else {
          const [a, b] = splitSegment(piece, left);
          now.push(a);
          close();
          if (b) rest.unshift(b);
        }
      }
    }
    close();
  }
  if (panels.length === 0) return [];

  const pages: PanelPage[] = [];
  for (let i = 0; i < panels.length; i += boxes.length) {
    const page = panels.slice(i, i + boxes.length);
    const last = page[page.length - 1];
    while (!flows && page.length < boxes.length) page.push({ key: `quiet-${i + page.length}`, speaker: last.speaker, segments: [], opens: false, at: 1, quiet: true, seed: seedOf(`${last.key}${page.length}`) });
    pages.push({ panels: page, grid, shape });
  }
  return pages;
}

export type PageKind = "cover" | "splash" | "recap" | "credits" | "panels" | "ad" | "pinup" | "teaser" | "letters" | "soapbox";
/** What an issue has to offer. Anything empty gets no page. */
export type IssueParts<Ad = unknown, Pin = unknown> = {
  issueId: string;
  scenes: Scene[];
  grid?: Grid | null;
  shape?: Shape | null;
  hasSplash: boolean;
  hasRecap: boolean;
  hasWriter: boolean;
  ads: { mid: Ad[]; end: Ad[]; back: Ad[] };
  pinUps: Pin[];
  hasTeaser: boolean;
  hasLetters: boolean;
  hasSoapbox: boolean;
};
export type ComicPage<Ad = unknown, Pin = unknown> = { key: string; issueId: string; at: number } & (
  | { kind: "cover" | "splash" | "recap" | "credits" | "teaser" | "letters" | "soapbox" }
  | { kind: "panels"; page: PanelPage; number: number }
  | { kind: "ad"; ad: Ad }
  | { kind: "pinup"; pin: Pin }
);

/** Cover, splash, recap, bullpen, panels with an ad halfway, ads, pin-ups, the next issue, letters, soapbox, back cover. */
export function composeIssue<Ad, Pin>(parts: IssueParts<Ad, Pin>, interior: Interior): ComicPage<Ad, Pin>[] {
  const out: ComicPage<Ad, Pin>[] = [];
  const id = parts.issueId;
  const add = (kind: "cover" | "splash" | "recap" | "credits" | "teaser" | "letters" | "soapbox", at: number) => out.push({ key: `${id}:${kind}`, issueId: id, at, kind });
  add("cover", 0);
  if (interior.splash.on && parts.hasSplash) add("splash", 0);
  if (interior.recap.on && parts.hasRecap) add("recap", 0);
  if (interior.credits.on && parts.hasWriter) add("credits", 0);
  const pages = fillPages(parts.scenes, interior, parts);
  const half = Math.ceil(pages.length / 2);
  const ads = interior.ads.on ? parts.ads : { mid: [], end: [], back: [] };
  const place = (list: Ad[], where: string, at: number) => list.forEach((ad, i) => out.push({ key: `${id}:ad-${where}-${i}`, issueId: id, at, kind: "ad", ad }));
  pages.forEach((page, i) => {
    out.push({ key: `${id}:page-${i}`, issueId: id, at: page.panels[0].at, kind: "panels", page, number: i + 1 });
    // Nobody wants an ad in the middle of a two-page story.
    if (i + 1 === half && pages.length >= 4) place(ads.mid, "mid", pages[half]?.panels[0].at ?? 1);
  });
  if (pages.length < 4) place(ads.mid, "mid", 1);
  place(ads.end, "end", 1);
  if (interior.pinUps.on) parts.pinUps.forEach((pin, i) => out.push({ key: `${id}:pin-${i}`, issueId: id, at: 1, kind: "pinup", pin }));
  if (parts.hasTeaser) add("teaser", 1);
  if (parts.hasLetters) add("letters", 1);
  if (interior.soapbox.on && parts.hasSoapbox) add("soapbox", 1);
  place(ads.back, "back", 1);
  return out;
}
