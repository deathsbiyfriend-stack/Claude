"use client";
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type Ref } from "react";
import { useCalm } from "@/components/providers/motion-provider";
import { layOut, within, type Item, type Zoom } from "@/lib/timeline/layout";
import type { StreamEra, StreamEvent, StreamFace, StreamTeam } from "@/lib/timeline/stream";
import { EmptyEra, EraBand, EventNode, PresentDay, type LiveThread } from "./node";
import { Strands } from "./strands";

/** With fewer than this, all of them are drawn at once. */
const FEW = 200;
/** Drawn before the browser has said how big its window is. */
const FIRST = 24;

const WIDE = "(min-width: 48rem)";
const watchWidth = (heard: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", heard);
  return () => query.removeEventListener("change", heard);
};

export type SpineHandle = { /** Scrolls to an event. With `focus`, the keyboard goes along. */ reveal: (id: string, how?: { focus?: boolean; jump?: boolean }) => boolean; toEra: (order: number) => void; toNow: () => void };
type Props = {
  ref?: Ref<SpineHandle>;
  eras: StreamEra[];
  events: StreamEvent[];
  faces: Record<string, StreamFace>;
  teams: StreamTeam[];
  zoom: Zoom;
  /** Some events are left out, so an empty era does not mean an unwritten one. */
  filtered: boolean;
  /** The events of the one story somebody is following. */
  story: Set<string> | null;
  found: string | null;
  threads: LiveThread[];
  /** What stays on top of the page, above the line. */
  covered: () => number;
  onOpen: (id: string) => void;
  onAdd: (era: StreamEra) => void;
  onWhere: (order: number, far: number) => void;
};

const none: StreamFace[] = [];
const middleOf = (i: Item, w: "wide" | "narrow") => i[w].top + i.dot[w];

/** The line itself, oldest at the top. Only what is near the screen is drawn. */
export function TimelineSpine({ ref, eras, events, faces, teams, zoom, filtered, story, found, threads, covered, onOpen, onAdd, onWhere }: Props) {
  const calm = useCalm();
  const root = useRef<HTMLDivElement>(null);
  const isWide = useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches, () => null);
  const width = isWide === false ? "narrow" : "wide";
  const { items, height } = useMemo(() => layOut(eras, events, zoom, { showEmpty: !filtered, showNow: eras.some((e) => e.protected) }), [eras, events, zoom, filtered]);
  const many = events.length > FEW;
  const [range, setRange] = useState<[number, number]>([0, FIRST]);
  const [pointed, setPointed] = useState<string | null>(null);
  const byTeam = useMemo(() => new Map(teams.map((t) => [t.slug, t])), [teams]);
  const people = useMemo(() => new Map(events.map((e) => [e.id, e.characterIds.length ? e.characterIds.flatMap((id) => faces[id] ?? []) : none])), [events, faces]);
  const counts = useMemo(() => events.reduce((n, e) => n.set(e.eraId, (n.get(e.eraId) ?? 0) + 1), new Map<string, number>()), [events]);

  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

  // What is on the screen, and which era the reader is in.
  useLayoutEffect(() => {
    const line = root.current!;
    const unit = rem();
    const bands = items.filter((i) => i.kind === "era");
    let frame = 0;
    const look = () => {
      frame = 0;
      const top = -line.getBoundingClientRect().top / unit;
      const tall = window.innerHeight / unit;
      if (many) {
        const [a, b] = within(items, width, top - tall, top + tall * 2);
        setRange((was) => (was[0] === a && was[1] === b ? was : [a, b]));
      }
      const middle = top + tall * 0.45;
      const at = Math.max(0, bands.findLastIndex((i) => i[width].top <= middle));
      if (!bands[at]) return;
      const [from, to] = [bands[at][width].top, bands[at + 1]?.[width].top ?? height[width]];
      line.style.setProperty("--era", bands[at].era.color);
      onWhere(bands[at].era.order, Math.min(1, Math.max(0, (middle - from) / (to - from))));
    };
    const soon = () => (frame ||= requestAnimationFrame(look));
    look();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
    };
  }, [items, height, width, many, onWhere]);

  // Letting go of the page near an event brings that event to the middle.
  useEffect(() => {
    const page = document.documentElement.style;
    page.scrollPaddingTop = `${covered()}px`;
    page.scrollSnapType = calm || zoom === "overview" ? "" : "y proximity";
    return () => {
      page.scrollPaddingTop = "";
      page.scrollSnapType = "";
    };
  }, [calm, zoom, covered]);

  const goTo = useCallback(
    (item: Item, how: { jump?: boolean; toTop?: boolean } = {}) => {
      const unit = rem();
      const above = covered();
      const start = root.current!.getBoundingClientRect().top + window.scrollY + item[width].top * unit;
      const room = window.innerHeight - above;
      const top = how.toTop ? start - above - 0.75 * unit : start + (item[width].height * unit) / 2 - above - room / 2;
      window.scrollTo({ top, behavior: calm || how.jump ? "instant" : "smooth" });
    },
    [calm, covered, width],
  );
  const reveal = useCallback<SpineHandle["reveal"]>(
    (id, how = {}) => {
      const item = items.find((i) => i.key === id);
      if (!item) return false;
      goTo(item, how);
      if (how.focus) {
        // It may not be drawn until the page gets there.
        let tries = 150;
        const focus = () => {
          const node = document.getElementById(`event-${id}`);
          if (node) node.focus({ preventScroll: true });
          else if (tries-- > 0) requestAnimationFrame(focus);
        };
        focus();
      }
      return true;
    },
    [items, goTo],
  );
  useImperativeHandle(
    ref,
    () => ({
      reveal,
      toEra: (order) => {
        const band = items.find((i) => i.kind === "era" && i.era.order === order);
        if (band) goTo(band, { toTop: true });
      },
      toNow: () => {
        const now = items.find((i) => i.kind === "now") ?? items.findLast((i) => i.kind === "era");
        if (now) goTo(now);
      },
    }),
    [items, goTo, reveal],
  );

  // The arrow keys step from one event to the next.
  useEffect(() => {
    const steps = items.filter((i) => i.kind === "event");
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable], [role=combobox], [role=listbox], [role=menu], [role=slider], [role=tablist]") || document.querySelector("[role=dialog]")) return;
      const down = e.key === "ArrowDown";
      const here = target.closest<HTMLElement>("[data-event]")?.dataset.event;
      let next = here ? steps.findIndex((i) => i.key === here) + (down ? 1 : -1) : -1;
      if (!here) {
        const middle = (window.innerHeight / 2 - root.current!.getBoundingClientRect().top) / rem();
        next = down ? steps.findIndex((i) => middleOf(i, width) > middle) : steps.findLastIndex((i) => middleOf(i, width) < middle);
      }
      if (!steps[next]) return; // past either end, the page scrolls as it always does
      e.preventDefault();
      reveal(steps[next].key, { focus: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, width, reveal]);

  const shown = many ? items.slice(range[0], range[1]) : items;
  const rail = (w: "wide" | "narrow", end: number) => `linear-gradient(to bottom, ${items.filter((i) => i.kind === "era").map((i) => `${i.era.color} ${((i[w].top / end) * 100).toFixed(2)}%`).join(", ")})`;
  const last = items.at(-1);
  const end = { wide: last?.kind === "now" ? middleOf(last, "wide") : height.wide, narrow: last?.kind === "now" ? middleOf(last, "narrow") : height.narrow };

  const links = useMemo(() => {
    if (isWide === null) return [];
    const drawn = new Map(shown.filter((i) => i.event).map((i) => [i.key, i]));
    return [...drawn.values()].flatMap((to, n) => {
      const from = to.event!.causedBy ? drawn.get(to.event!.causedBy) : undefined;
      if (!from) return [];
      const [a, b] = [middleOf(from, width), middleOf(to, width)];
      const reach = zoom === "overview" ? 1.6 : width === "wide" ? Math.min(3.6, 1.6 + (b - a) * 0.05) * (n % 2 ? 1 : -1) : -0.85;
      const bend = Math.min((b - a) * 0.3, 4);
      return [{ from: from.key, to: to.key, d: `M0 ${a}C${reach * 1.33} ${a + bend} ${reach * 1.33} ${b - bend} 0 ${b}` }];
    });
  }, [shown, isWide, width, zoom]);

  return (
    <div
      ref={root}
      className="ts"
      data-zoom={zoom}
      data-testid="stream"
      style={{ "--high-w": `${height.wide}rem`, "--high-n": `${height.narrow}rem`, "--end-w": `${end.wide}rem`, "--end-n": `${end.narrow}rem`, "--rail-w": rail("wide", end.wide), "--rail-n": rail("narrow", end.narrow), "--era": eras[0]?.color } as CSSProperties}
    >
      <div className="ts-course" aria-hidden>
        <div className="ts-flow">
          <Strands />
        </div>
      </div>
      <span className="ts-line" aria-hidden />
      {links.length > 0 && (
        <svg className="ts-links" viewBox="0 0 1 1" aria-hidden>
          {links.map((l) => (
            <path key={l.to} d={l.d} data-lit={pointed === l.from || pointed === l.to || (story !== null && story.has(l.from) && story.has(l.to))} data-dim={story !== null && !(story.has(l.from) && story.has(l.to))} />
          ))}
        </svg>
      )}
      {shown.map((item) => {
        if (item.kind === "era") return <EraBand key={item.key} item={item} count={counts.get(item.era.id) ?? 0} overview={zoom === "overview"} />;
        if (item.kind === "empty") return <EmptyEra key={item.key} item={item} overview={zoom === "overview"} onAdd={onAdd} />;
        if (item.kind === "now") return <PresentDay key={item.key} item={item} threads={threads} />;
        const e = item.event!;
        return (
          <EventNode
            key={item.key}
            item={item}
            event={e}
            faces={people.get(e.id) ?? none}
            team={e.faction ? byTeam.get(e.faction) : undefined}
            overview={zoom === "overview"}
            dim={story !== null && !story.has(e.id)}
            found={found === e.id}
            appear
            onOpen={onOpen}
            onPoint={setPointed}
          />
        );
      })}
    </div>
  );
}
