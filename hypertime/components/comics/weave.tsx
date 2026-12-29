"use client";
import { Maximize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { selectClass } from "@/components/field";
import Link from "@/components/link";
import { useCalm } from "@/components/providers/motion-provider";
import { Button } from "@/components/ui/button";
import { RUN_TYPES } from "@/lib/comics/kinds";
import type { Weave, WeaveEdge, WeaveNode } from "@/lib/comics/weave";
import { around, hang, strand, type Spot } from "@/lib/comics/weave-layout";
import { cn } from "@/lib/utils";

const W = 56;
const H = 84;
type Thread = "crossover" | "cast" | "events" | "faction";
const THREADS: Record<Thread, { name: string; color: string }> = {
  crossover: { name: "A crossover", color: "#ffc629" },
  cast: { name: "The same people in it", color: "#e5283c" },
  events: { name: "The same history", color: "#38a7ff" },
  faction: { name: "The same team", color: "#7bd88f" },
};
const threadsOf = (e: WeaveEdge) => (Object.keys(THREADS) as Thread[]).filter((t) => (t === "cast" || t === "events" ? e[t].length > 0 : e[t]));
type View = { x: number; y: number; w: number; h: number };

/** Every comic on the rack as a cover on a board, with threads between the ones that have something to do with each other. */
export function WeaveBoard({ weave, first }: { weave: Weave; /** The comic to look at first. */ first: string | null }) {
  const calm = useCalm();
  const [want, setWant] = useState({ faction: "", person: "", era: "", series: "" });
  const [picked, setPicked] = useState<string | null>(first);
  const [over, setOver] = useState<string | null>(null);
  const series = useMemo(() => [...new Set(weave.nodes.flatMap((n) => n.series ?? []))].sort(), [weave]);
  const nodes = useMemo(() => weave.nodes.filter((n) => (!want.faction || n.faction === want.faction) && (!want.person || n.cast.includes(want.person)) && (!want.era || n.eras.includes(want.era)) && (!want.series || n.series === want.series)), [weave, want]);
  const edges = useMemo(() => {
    const ids = new Set(nodes.map((n) => n.id));
    return weave.edges.filter((e) => ids.has(e.a) && ids.has(e.b));
  }, [weave, nodes]);
  const spots = useMemo(() => hang(nodes.map((n) => n.id), edges), [nodes, edges]);
  const whole = useMemo(() => around(spots.values()), [spots]);
  const [view, setView] = useState<View>(whole);
  const [fitted, setFitted] = useState(whole);
  // Another filter hangs the board anew, so the whole of it comes back into view.
  if (fitted !== whole) {
    setFitted(whole);
    setView(whole);
  }
  const drawn = useDrawnIn(spots, calm);
  const active = over ?? picked;
  const near = useMemo(() => new Set(edges.flatMap((e) => (e.a === active ? [e.b] : e.b === active ? [e.a] : []))), [edges, active]);
  const chosen = picked ? (nodes.find((n) => n.id === picked) ?? null) : null;

  const svg = useRef<SVGSVGElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const perPixel = () => {
    const box = svg.current!.getBoundingClientRect();
    return Math.max(view.w / box.width, view.h / box.height);
  };
  const zoom = useCallback(
    (by: number, at?: { x: number; y: number }) =>
      setView((v) => {
        const w = Math.min(Math.max(whole.w, whole.h) * 2, Math.max(320, v.w * by));
        const how = w / v.w;
        const on = at ?? { x: v.x + v.w / 2, y: v.y + v.h / 2 };
        return { x: on.x - (on.x - v.x) * how, y: on.y - (on.y - v.y) * how, w, h: v.h * how };
      }),
    [whole],
  );
  const toBoard = useCallback((clientX: number, clientY: number) => {
    const m = svg.current?.getScreenCTM();
    return m ? new DOMPoint(clientX, clientY).matrixTransform(m.inverse()) : undefined;
  }, []);
  useEffect(() => {
    const el = svg.current;
    // The page scrolls past the board. With Ctrl (or a pinch on a touchpad) the wheel zooms.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.004), toBoard(e.clientX, e.clientY));
    };
    el?.addEventListener("wheel", wheel, { passive: false });
    return () => el?.removeEventListener("wheel", wheel);
  }, [zoom, toBoard]);
  const down = (e: PointerEvent) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = 0;
  };
  const move = (e: PointerEvent) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (moved.current > 6 && !svg.current!.hasPointerCapture(e.pointerId)) svg.current!.setPointerCapture(e.pointerId);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0 && after > 0) zoom(before / after, toBoard((e.clientX + other.x) / 2, (e.clientY + other.y) / 2));
    } else {
      const k = perPixel();
      setView((v) => ({ ...v, x: v.x - dx * k, y: v.y - dy * k }));
    }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent) => void fingers.current.delete(e.pointerId);

  const filter = (key: keyof typeof want, label: string, any: string, options: [string, string][]) =>
    options.length > 0 && (
      <select aria-label={label} value={want[key]} onChange={(e) => setWant({ ...want, [key]: e.target.value })} className={cn(selectClass, "w-auto min-w-0 flex-1 basis-40")}>
        <option value="">{any}</option>
        {options.map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {filter("faction", "Team", "Any team", weave.factions.map((f) => [f.slug, f.name]))}
        {filter("person", "Character", "Anybody in it", weave.people.map((p) => [p.id, p.name]))}
        {filter("era", "Era", "Any era", weave.eras.map((e) => [e.id, e.name]))}
        {filter("series", "Series", "Any series", series.map((s) => [s, s]))}
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="cx-board">
          <svg
            ref={svg}
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            role="group"
            aria-label={`${nodes.length} comics and ${edges.length} connections`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onClick={() => moved.current <= 6 && setPicked(null)}
            data-testid="weave"
          >
            <g fill="none" strokeLinecap="round">
              {edges.map((e) => {
                const on = e.a === active || e.b === active;
                const [a, b] = [drawn.get(e.a), drawn.get(e.b)];
                return a && b && threadsOf(e).map((t, i) => <path key={`${e.a}${e.b}${t}`} d={strand(pin(a), pin(b), i)} stroke={THREADS[t].color} strokeWidth={on ? 4 : 2.4} opacity={active ? (on ? 1 : 0.1) : 0.75} data-thread={t} data-on={on || undefined} />);
              })}
            </g>
            {nodes.map((n) => {
              const at = drawn.get(n.id);
              if (!at) return null;
              const dim = active && active !== n.id && !near.has(n.id);
              return (
                <g
                  key={n.id}
                  transform={`translate(${at.x} ${at.y}) rotate(${tilt(n.id)})`}
                  role="button"
                  tabIndex={0}
                  aria-label={n.title}
                  aria-pressed={picked === n.id}
                  className="cx-node"
                  opacity={dim ? 0.3 : 1}
                  onPointerEnter={(e) => e.pointerType === "mouse" && setOver(n.id)}
                  onPointerLeave={() => setOver(null)}
                  onFocus={(e) => e.currentTarget.matches(":focus-visible") && setPicked(n.id)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (moved.current <= 6) setPicked(n.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    setPicked(n.id);
                  }}
                  data-run={n.id}
                >
                  <rect x={-W / 2 - 4} y={-H / 2 - 4} width={W + 8} height={H + 8} fill="transparent" stroke={picked === n.id ? "#ffc629" : "none"} strokeWidth="4" />
                  {n.cover ? <image href={n.cover} x={-W / 2} y={-H / 2} width={W} height={H} preserveAspectRatio="xMidYMid slice" /> : <Plain title={n.title} />}
                  <circle cy={-H / 2 + 5} r="4.5" fill="#f4efe2" stroke="#14100a" strokeWidth="1.2" />
                  <text y={H / 2 + 15} textAnchor="middle" className="cx-node-name">
                    {n.title.length > 24 ? `${n.title.slice(0, 22).trim()}...` : n.title}
                  </text>
                </g>
              );
            })}
          </svg>
          {nodes.length === 0 && <p className="absolute inset-0 grid place-items-center p-6 text-center text-lg font-semibold">No comic on the rack fits that.</p>}
          <div className="absolute right-3 bottom-3 flex gap-1">
            <Button variant="secondary" size="icon" aria-label="Closer" onClick={() => zoom(0.75)}>
              <Plus />
            </Button>
            <Button variant="secondary" size="icon" aria-label="Further away" onClick={() => zoom(1.33)}>
              <Minus />
            </Button>
            <Button variant="secondary" size="icon" aria-label="The whole board" onClick={() => setView(whole)}>
              <Maximize />
            </Button>
          </div>
        </div>
        <aside className="space-y-4">
          {chosen ? <Chosen key={chosen.id} node={chosen} edges={edges} nodes={nodes} onPick={setPicked} /> : <p className="rounded-md bg-card p-5 text-muted-foreground">Pick a comic to see what it has to do with the others. Drag the board to move it.</p>}
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold lg:flex-col" aria-label="What the threads mean">
            {Object.values(THREADS).map((t) => (
              <li key={t.name} className="flex items-center gap-2.5">
                <span className="h-1 w-8 rounded-full bg-(--thread)" style={{ "--thread": t.color } as CSSProperties} aria-hidden />
                {t.name}
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {weave.left > 0 && <p className="text-sm text-muted-foreground">The board shows the {weave.nodes.length} comics that had an issue last. {weave.left} more are on the rack.</p>}
    </div>
  );
}

function Chosen({ node: n, edges, nodes, onPick }: { node: WeaveNode; edges: WeaveEdge[]; nodes: WeaveNode[]; onPick: (id: string) => void }) {
  const ties = edges.filter((e) => e.a === n.id || e.b === n.id);
  return (
    <section className="rounded-md bg-card p-5" aria-live="polite" data-testid="weave-chosen">
      <h2 className="text-2xl leading-tight [overflow-wrap:anywhere]">{n.title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {RUN_TYPES[n.type].name}, {n.issues} {n.issues === 1 ? "issue" : "issues"}
        {n.series && `. ${n.series}`}
      </p>
      <Button asChild variant="gold" className="mt-3">
        <Link href={`/comics/runs/${n.id}`}>Open it</Link>
      </Button>
      {ties.length === 0 ? (
        <p className="mt-4 text-muted-foreground">It stands on its own, for now.</p>
      ) : (
        <ul className="mt-4 max-h-80 space-y-3 overflow-y-auto">
          {ties.map((e) => {
            const other = nodes.find((x) => x.id === (e.a === n.id ? e.b : e.a))!;
            return (
              <li key={other.id} className="border-t border-input pt-3">
                <button type="button" onClick={() => onPick(other.id)} className="text-left font-bold [overflow-wrap:anywhere] hover:underline">
                  {other.title}
                </button>
                <p className="text-sm leading-snug text-muted-foreground">
                  {[e.crossover && "They cross over", e.cast.length > 0 && `Both have ${list(e.cast)}`, e.events.length > 0 && `Both touch ${list(e.events)}`, e.faction && "The same team"].filter(Boolean).join(". ")}.
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
const list = (all: string[]) => (all.length > 4 ? `${all.slice(0, 3).join(", ")} and ${all.length - 3} more` : all.join(", ").replace(/, ([^,]*)$/, " and $1"));

/** Where the pin is, that the threads are tied to. */
const pin = (s: Spot) => ({ x: s.x, y: s.y - H / 2 + 5 });
/** Nobody hangs things quite straight. */
const tilt = (id: string) => ((parseInt(id.slice(-4), 16) || 0) % 9) - 4;

const Plain = ({ title }: { title: string }) => (
  <g>
    <rect x={-W / 2} y={-H / 2} width={W} height={H} fill="#b3122a" />
    <text textAnchor="middle" y="10" fontSize="34" fontWeight="900" fill="#ffd23f">
      {title[0]?.toUpperCase()}
    </text>
  </g>
);

/** The covers fly from the middle to where they hang. Somebody who wants no movement finds them hanging there. */
function useDrawnIn(spots: Map<string, Spot>, calm: boolean) {
  const [part, setPart] = useState({ of: spots, done: 1 });
  useEffect(() => {
    if (calm) return;
    let frame = 0;
    const from = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - from) / 900);
      setPart({ of: spots, done: 1 - (1 - t) ** 3 });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [spots, calm]);
  const done = calm || part.of !== spots ? 1 : part.done;
  return useMemo(() => (done === 1 ? spots : new Map([...spots].map(([id, s]) => [id, { x: s.x * done, y: s.y * done }]))), [spots, done]);
}
