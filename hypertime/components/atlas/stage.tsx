"use client";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from "react";
import type { Alive } from "@/lib/atlas/drawing";
import type { Box, Spot } from "@/lib/atlas/shapes";
import { paletteOf, type Skin } from "@/lib/atlas/skins";
import { cn } from "@/lib/utils";
import { drawingOf, type Drawn } from "./art";
import { sizeAt } from "./layout";
import { paint, prepare, restyle, type Ready, type View } from "./paint";
import { toScreen, useView, type Size, type Views } from "./use-view";

type World = { key: string; width: number; height: number };
/** Everything there is to see of a world, which can be a little more than its map. */
export const frameOf = (world: World, frame?: Box): Box => frame ?? { x: 0, y: 0, w: world.width, h: world.height };
type Thing = { at: Spot; dx: number; dy: number };
type Shelf = { put: (el: HTMLElement, thing: Thing) => () => void; move: (el: HTMLElement, at: Spot) => void };
const StageContext = createContext<Shelf | null>(null);

/** More of the map is drawn than there is to see, so that there is something there when somebody looks around. */
const MARGIN = 1.5;

const useDrawing = (key: string) => {
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  useEffect(() => {
    let here = true;
    void drawingOf(key).then((d) => {
      if (here) setDrawn(d);
      void d.late?.then((pictures) => here && pictures.size > 0 && setDrawn({ ...d, pictures }));
    });
    return () => void (here = false);
  }, [key]);
  return drawn;
};

/** A map to look around on. What stands on it are its children: see Pinned. */
export function useStage(world: World, skin: Skin, views: Views & { frame?: Box }, still = false) {
  const box = useRef<HTMLDivElement>(null);
  const sharp = useRef<HTMLCanvasElement>(null);
  const far = useRef<HTMLCanvasElement>(null);
  const lines = useRef<SVGGElement>(null);
  const zoomed = useRef(0);
  const things = useRef(new Map<HTMLElement, Thing>());
  const ready = useRef<Ready | null>(null);
  const painted = useRef<(View & { w: number; h: number }) | null>(null);
  const drawn = useDrawing(world.key);
  const [shown, setShown] = useState(false);

  const place = useCallback((el: HTMLElement, { at, dx, dy }: Thing, v: View, size: Size) => {
    const [x, y] = toScreen(v, size, at);
    el.style.transform = `translate3d(${Math.round((x + dx) * 2) / 2}px, ${Math.round((y + dy) * 2) / 2}px, 0)`;
  }, []);

  const draw = useCallback((v: View, size: Size) => {
    const canvas = sharp.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !ready.current) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const [w, h] = still ? [size.w, size.h] : [Math.round(size.w * MARGIN), Math.round(size.h * MARGIN)];
    const [pw, ph] = [Math.round(w * ratio), Math.round(h * ratio)];
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
    paint(ctx, ready.current, v, w, h, ratio);
    painted.current = { ...v, w, h };
  }, [still]);

  const onFrame = useCallback(
    (v: View, size: Size, settled: boolean) => {
      const p = painted.current;
      if (settled && (!p || p.x !== v.x || p.y !== v.y || p.k !== v.k || (!still && Math.abs(p.w - size.w * MARGIN) > 1))) draw(v, size);
      const now = painted.current;
      if (now && sharp.current) {
        const [cx, cy] = toScreen(v, size, [now.x, now.y]);
        const s = v.k / now.k;
        sharp.current.style.transform = `translate3d(${cx - (now.w * s) / 2}px, ${cy - (now.h * s) / 2}px, 0) scale(${s})`;
      }
      if (far.current) {
        const [x, y] = toScreen(v, size, [0, 0]);
        far.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${(world.width * v.k) / (far.current.width || 1)})`;
      }
      // Lines are as wide as they are, and not told to keep their width: Safari then forgets to wipe away what it drew before.
      if (lines.current && zoomed.current !== v.k) lines.current.style.setProperty("--u", String(1 / (zoomed.current = v.k)));
      lines.current?.setAttribute("transform", `translate(${size.w / 2 - v.x * v.k} ${size.h / 2 - v.y * v.k}) scale(${v.k})`);
      for (const [el, thing] of things.current) place(el, thing, v, size);
    },
    [draw, place, still, world.width],
  );
  const [look, level] = useView(box, frameOf(world, views.frame), views, onFrame, still);

  // A new look, or the drawing has only just arrived.
  useEffect(() => {
    if (!drawn) return;
    ready.current = ready.current ? restyle(ready.current, skin, drawn.pictures) : prepare(world, drawn.art, skin, drawn.pictures);
    const ctx = far.current?.getContext("2d");
    if (ctx && !still) {
      const scale = Math.min(1, 1100 / world.width);
      far.current!.width = Math.round(world.width * scale);
      far.current!.height = Math.round(world.height * scale);
      paint(ctx, ready.current, { x: world.width / 2, y: world.height / 2, k: scale }, far.current!.width, far.current!.height, 1);
    }
    painted.current = null;
    const now = look.now();
    if (now) onFrame(now, look.size(), true);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the canvas is an external system, and it has just been painted
    setShown(true);
  }, [drawn, skin, world, still, look, onFrame]);

  const shelf = useMemo<Shelf>(
    () => ({
      put: (el, thing) => {
        things.current.set(el, thing);
        const now = look.now();
        if (now) place(el, thing, now, look.size());
        return () => void things.current.delete(el);
      },
      move: (el, at) => {
        const thing = things.current.get(el);
        if (!thing) return;
        thing.at = at;
        const now = look.now();
        if (now) place(el, thing, now, look.size());
      },
    }),
    [look, place],
  );
  const refs = useMemo(() => ({ box, sharp, far, lines, shelf }), [shelf]);
  return { refs, look, level, drawn, shown };
}
type Refs = ReturnType<typeof useStage>["refs"];

type StageProps = { refs: Refs; drawn: Drawn | null; shown: boolean; world: World; skin: Skin; still?: boolean; label: string; /** How close somebody is, which says how large everybody stands on it. */ zoom?: number; /** Drawn in the measure of the map, above the ground and below everybody. */ shapes?: ReactNode; children?: ReactNode; className?: string; /** Looked at from a later time. */ old?: boolean; onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void; onClick?: (e: MouseEvent<HTMLDivElement>) => void };

export function Stage({ refs: { box, sharp, far, lines, shelf }, drawn, shown, world, skin, still, label, zoom = 1, shapes, children, className, old, onKeyDown, onClick }: StageProps) {
  const palette = paletteOf(world.key, skin);
  const ground = { sea: palette.deep, space: palette.void, void: palette.void, abyss: palette.water, icefield: palette.snow }[drawn?.art.ground ?? "sea"];
  return (
    <StageContext.Provider value={shelf}>
      <div
        ref={box}
        role={still ? undefined : "region"}
        aria-label={still ? undefined : label}
        tabIndex={still ? undefined : 0}
        onKeyDown={onKeyDown}
        onClick={onClick}
        data-skin={skin}
        data-old={old || undefined}
        className={cn("atlas-stage", className)}
        style={{ "--ground": ground, "--s": sizeAt(zoom) } as CSSProperties}
      >
        <div className="atlas-ground" data-shown={shown || undefined} aria-hidden>
          <canvas ref={far} />
          <canvas ref={sharp} />
        </div>
        <svg className="atlas-lines" aria-hidden>
          <g ref={lines}>
            {!old && drawn?.art.alive?.map((a, i) => <Living key={i} what={a} color={palette[a.tone]} />)}
            {shapes}
          </g>
        </svg>
        {children}
      </div>
    </StageContext.Provider>
  );
}

/** Small things that move on a map by themselves. */
function Living({ what, color }: { what: Alive; color: string }) {
  if (what.kind === "pulse") return <circle className="atlas-pulse" cx={what.at[0]} cy={what.at[1]} r={what.r} fill="none" stroke={color} />;
  if (what.kind === "flow") return <path className="atlas-flow" d={`M${what.points.map((p) => p.join(" ")).join("L")}`} fill="none" stroke={color} strokeWidth={what.width} strokeLinecap="round" />;
  if (what.kind === "beam") return <path className="atlas-beam" d={`M${what.at.join(" ")}L${what.to.join(" ")}`} stroke={color} />;
  const { at: [x, y], rx, ry } = what;
  return (
    <circle className="atlas-orbit" r={what.r} fill={color} style={{ offsetPath: `path("M${x - rx} ${y}a${rx} ${ry} 0 1 1 ${2 * rx} 0a${rx} ${ry} 0 1 1 ${-2 * rx} 0")`, animationDuration: `${what.seconds}s` }} />
  );
}

/** Something that stays at its spot on the map, and the same size however close somebody is. */
export function Pinned({ at, dx = 0, dy = 0, className, children, ref }: { at: Spot; dx?: number; dy?: number; className?: string; children: ReactNode; ref?: RefObject<HTMLDivElement | null> }) {
  const own = useRef<HTMLDivElement>(null);
  const shelf = useContext(StageContext);
  const el = ref ?? own;
  const [x, y] = at;
  useLayoutEffect(() => shelf?.put(el.current!, { at: [x, y], dx, dy }), [shelf, el, x, y, dx, dy]);
  return (
    <div ref={el} className={cn("atlas-pinned", className)}>
      {children}
    </div>
  );
}
export const useShelf = () => useContext(StageContext);
