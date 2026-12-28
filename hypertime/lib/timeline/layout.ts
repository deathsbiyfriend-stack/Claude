import type { StreamEra, StreamEvent } from "./stream";

/**
 * Where everything on the Time Stream goes, worked out before any of it is drawn. Every piece has a set height, so
 * a page with hundreds of events only has to draw the few that are on the screen. Measured in rem, so that it grows
 * with the reader's own text size. `wide` has the line down the middle, and `narrow` is for phones.
 */
export type Zoom = "detail" | "overview";
export type Spot = { top: number; height: number };
export type Item = {
  key: string;
  kind: "era" | "event" | "empty" | "now";
  era: StreamEra;
  event?: StreamEvent;
  /** Which side of the line its card is on, on a wide screen. 0 is across it. */
  side: -1 | 0 | 1;
  wide: Spot;
  narrow: Spot;
  /** The middle of its dot, measured from its top. */
  dot: { wide: number; narrow: number };
};
export type Layout = { items: Item[]; height: { wide: number; narrow: number } };

type Size = { before: number; height: number; after: number; dot: number };
const size = (height: number, dot = height / 2, before = 0, after = 0): Size => ({ height, dot, before, after });

const SIZES: Record<Zoom, Record<"wide" | "narrow", { era: Size; event: Size; run: Size; fixed: Size; empty: Size; now: Size; /** Between the tops of two events in a row. */ step: number; gap: number }>> = {
  detail: {
    wide: { era: size(8.5, 4.25, 2, 2), event: size(12.5, 2.4), run: size(12.5, 2.4), fixed: size(16, 2, 1.5, 1.5), empty: size(10, 5), now: size(19, 2, 2.5), step: 6.75, gap: 1.25 },
    narrow: { era: size(9.5, 4.75, 2.5, 1.5), event: size(13, 2, 0, 1), run: size(13, 2, 0, 1), fixed: size(14.5, 2, 0.5, 1.5), empty: size(11.5, 5.75), now: size(23, 2, 2), step: 0, gap: 0 },
  },
  overview: {
    wide: { era: size(3.5, 1.75, 1.25, 0.75), event: size(1.75), run: size(2), fixed: size(2.75), empty: size(2.5), now: size(19, 2, 1.5), step: 0, gap: 0 },
    narrow: { era: size(3.5, 1.75, 1.25, 0.75), event: size(2), run: size(2.25), fixed: size(2.75), empty: size(2.5), now: size(23, 2, 1.5), step: 0, gap: 0 },
  },
};

export function layOut(eras: StreamEra[], events: StreamEvent[], zoom: Zoom, options: { /** Say where nothing has been written. */ showEmpty: boolean; /** End with the present. */ showNow: boolean }): Layout {
  const items: Item[] = [];
  const { wide, narrow } = SIZES[zoom];
  const zigzag = wide.step > 0;
  // How far down the cards reach on each side, and on a phone.
  let [left, right, single] = [0, 0, 0];
  let last = -Infinity;
  let side: 1 | -1 = -1;

  const across = (key: string, kind: Item["kind"], era: StreamEra, size: "era" | "empty" | "now" | "fixed", event?: StreamEvent) => {
    const [w, n] = [wide[size], narrow[size]];
    const first = items.length === 0;
    const top = Math.max(left, right) + (first ? 0 : w.before);
    const low = single + (first ? 0 : n.before);
    items.push({ key, kind, era, event, side: 0, wide: { top, height: w.height }, narrow: { top: low, height: n.height }, dot: { wide: w.dot, narrow: n.dot } });
    left = right = top + w.height + w.after;
    single = low + n.height + n.after;
    last = left - wide.step;
  };

  for (const era of eras) {
    across(`era-${era.id}`, "era", era, "era");
    const here = events.filter((e) => e.eraId === era.id);
    if (here.length === 0 && options.showEmpty) across(`empty-${era.id}`, "empty", era, "empty");
    side = -1;
    for (const event of here) {
      if (event.type === "FIXED_POINT") {
        across(event.id, "event", era, "fixed", event);
        continue;
      }
      const kind = event.type === "RUN_EVENT" ? "run" : "event";
      const [w, n] = [wide[kind], narrow[kind]];
      const reach = side < 0 ? left : right;
      const top = zigzag ? Math.max(last + wide.step, reach) : reach;
      items.push({ key: event.id, kind: "event", era, event, side: zigzag ? side : 0, wide: { top, height: w.height }, narrow: { top: single, height: n.height }, dot: { wide: w.dot, narrow: n.dot } });
      last = top;
      single += n.height + n.after;
      if (!zigzag) left = right = top + w.height;
      else if (side < 0) left = top + w.height + wide.gap;
      else right = top + w.height + wide.gap;
      side = side < 0 ? 1 : -1;
    }
  }
  const present = eras.find((e) => e.protected);
  if (present && options.showNow) across("now", "now", present, "now");
  return { items, height: { wide: Math.max(left, right), narrow: single } };
}

/** Which items touch a stretch of the page, as the first and one past the last. */
export function within(items: Item[], width: "wide" | "narrow", from: number, to: number): [number, number] {
  let start = items.findIndex((i) => i[width].top + i[width].height > from);
  if (start < 0) start = items.length;
  let end = start;
  while (end < items.length && items[end][width].top < to) end++;
  return [start, end];
}
