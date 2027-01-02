"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Box, Spot } from "@/lib/atlas/shapes";
import type { View } from "./paint";

export type Size = { w: number; h: number };
export const CLOSEST = 3.4;

/** What lies over the map on each side, so that the middle of the map is the middle of what is left. */
export type Inset = { left: number; right: number; top: number; bottom: number };
const NONE: Inset = { left: 0, right: 0, top: 0, bottom: 0 };
/** The view that has this spot in the middle of what is free. */
export const aim = ([x, y]: Spot, k: number, over: Inset = NONE): View => ({ k, x: x - (over.left - over.right) / 2 / k, y: y - (over.top - over.bottom) / 2 / k });
/** The whole of a stretch of map, as large as it fits. */
export function fitted(at: { x: number; y: number; w: number; h: number }, size: Size, over: Inset = NONE, most = 99): View {
  const k = Math.min((size.w - over.left - over.right) / at.w, (size.h - over.top - over.bottom) / at.h);
  return aim([at.x + at.w / 2, at.y + at.h / 2], Math.max(0.02, Math.min(most, k)), over);
}
/** Where a spot of the world is on the screen, and the other way round. */
export const toScreen = (v: View, size: Size, [x, y]: Spot): Spot => [size.w / 2 + (x - v.x) * v.k, size.h / 2 + (y - v.y) * v.k];
export const toWorld = (v: View, size: Size, [x, y]: Spot): Spot => [v.x + (x - size.w / 2) / v.k, v.y + (y - size.h / 2) / v.k];

export const calm = () => document.documentElement.dataset.motion === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Looking around: dragging, pinching, the wheel, the keys, and flying somewhere. The view itself never goes through React.
 * `onFrame` moves what is on the screen, up to sixty times a second, and `level` only changes when it matters how close somebody is.
 */
export type Views = { /** The whole map. */ home: (size: Size) => View; /** What is to be seen first, if that is something else. */ start?: (size: Size) => View; /** What lies over the map for as long as it is there. */ over?: (size: Size) => Inset; /** The ground goes on past its edges, so a narrow screen may begin inside of them. */ endless?: boolean };
export function useView(box: RefObject<HTMLDivElement | null>, frame: Box, { home, start = home, over = () => NONE, endless = false }: Views, onFrame: (view: View, size: Size, settled: boolean) => void, still = false) {
  const view = useRef<View | null>(null);
  const size = useRef<Size>({ w: 0, h: 0 });
  const [level, setLevel] = useState<{ k: number; w: number; h: number } | null>(null);
  const latest = useRef({ onFrame, home, start, over, frame, endless });
  useEffect(() => {
    latest.current = { onFrame, home, start, over, frame, endless };
  });
  const run = useRef({ frame: 0, settle: 0, flight: 0, drift: 0, level: 0 });

  const clamp = useCallback((v: View): View => {
    const { frame, over, endless } = latest.current;
    const { w, h } = size.current;
    const lid = over(size.current);
    const [free, high] = [Math.max(80, w - lid.left - lid.right), Math.max(80, h - lid.top - lid.bottom)];
    // No farther away than all of it: beyond that there is only emptiness to see. A phone on its side shows the middle of it instead of something tiny.
    const [across, down] = [free / frame.w, high / frame.h];
    const whole = Math.max(Math.min(across, down), across * 0.55, endless ? down * 0.62 : 0);
    const k = Math.min(Math.max(CLOSEST, whole), Math.max(whole, v.k));
    // What does not fill the screen stays in the middle of it. The rest may be pulled up to its edge, and from close by its edge may come to the middle.
    const loose = Math.min(1, Math.max(0, k / whole - 1) * 0.6);
    const within = (at: number, from: number, side: number, room: number, shift: number) => {
      const half = (room / 2 / k) * (1 - loose);
      const middle = from + side / 2;
      return Math.min(Math.max(middle, from + side - half), Math.max(Math.min(middle, from + half), at + shift)) - shift;
    };
    return { k, x: within(v.x, frame.x, frame.w, free, (lid.left - lid.right) / 2 / k), y: within(v.y, frame.y, frame.h, high, (lid.top - lid.bottom) / 2 / k) };
  }, []);

  const show = useCallback((settled: boolean) => {
    const v = view.current;
    if (!v) return;
    latest.current.onFrame(v, size.current, settled);
    const r = run.current;
    if (settled || Math.abs(Math.log(v.k / (r.level || v.k))) > 0.16) {
      r.level = v.k;
      setLevel((was) => (was && Math.abs(was.k / v.k - 1) < 0.004 && was.w === size.current.w && was.h === size.current.h ? was : { k: v.k, ...size.current }));
    }
  }, []);
  const set = useCallback(
    (next: View) => {
      view.current = clamp(next);
      const r = run.current;
      if (!r.frame)
        r.frame = requestAnimationFrame(() => {
          r.frame = 0;
          show(false);
        });
      clearTimeout(r.settle);
      r.settle = window.setTimeout(() => show(true), 110);
    },
    [clamp, show],
  );
  const stop = useCallback(() => {
    cancelAnimationFrame(run.current.flight);
    cancelAnimationFrame(run.current.drift);
  }, []);

  /** Goes there smoothly, or at once for whoever does not want things to move. `ahead` leaves room for a panel. */
  const flyTo = useCallback(
    (to: View, ms = 650) =>
      new Promise<void>((done) => {
        const from = view.current;
        if (!from) return done();
        stop();
        const end = clamp(to);
        if (calm() || ms === 0) {
          set(end);
          return done();
        }
        const began = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - began) / ms);
          const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
          const k = from.k * (end.k / from.k) ** e;
          // The same path whether it gets closer or farther away: the spot in the middle moves as fast as the screen does.
          const along = Math.abs(end.k - from.k) < 1e-4 ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / end.k);
          set({ k, x: from.x + (end.x - from.x) * along, y: from.y + (end.y - from.y) * along });
          if (t < 1) run.current.flight = requestAnimationFrame(step);
          else done();
        };
        run.current.flight = requestAnimationFrame(step);
      }),
    [clamp, set, stop],
  );
  const zoomAt = useCallback(
    (factor: number, at?: Spot) => {
      const v = view.current;
      if (!v) return;
      const k = clamp({ ...v, k: v.k * factor }).k;
      const [px, py] = at ?? [size.current.w / 2, size.current.h / 2];
      const [wx, wy] = toWorld(v, size.current, [px, py]);
      set({ k, x: wx - (px - size.current.w / 2) / k, y: wy - (py - size.current.h / 2) / k });
    },
    [clamp, set],
  );
  const zoomBy = useCallback(
    (factor: number, at?: Spot) => {
      const v = view.current;
      if (!v) return;
      const k = clamp({ ...v, k: v.k * factor }).k;
      const [px, py] = at ?? [size.current.w / 2, size.current.h / 2];
      const [wx, wy] = toWorld(v, size.current, [px, py]);
      void flyTo({ k, x: wx - (px - size.current.w / 2) / k, y: wy - (py - size.current.h / 2) / k }, 260);
    },
    [clamp, flyTo],
  );
  const fit = useCallback(() => void flyTo(latest.current.home(size.current), 500), [flyTo]);
  const panBy = useCallback(
    (dx: number, dy: number) => {
      const v = view.current;
      if (v) void flyTo({ ...v, x: v.x + dx / v.k, y: v.y + dy / v.k }, 180);
    },
    [flyTo],
  );

  // How big the map is on the screen. The first answer also decides where it opens.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      if (w < 2 || h < 2) return;
      const first = !view.current;
      size.current = { w, h };
      if (first) view.current = clamp(latest.current.start({ w, h }));
      set(view.current!);
      if (first) show(true);
    });
    look.observe(el);
    const r = run.current;
    return () => {
      look.disconnect();
      cancelAnimationFrame(r.frame);
      cancelAnimationFrame(r.flight);
      cancelAnimationFrame(r.drift);
      clearTimeout(r.settle);
      r.frame = 0;
    };
  }, [box, clamp, set, show]);

  useEffect(() => {
    const el = box.current;
    if (!el || still) return;
    const fingers = new Map<number, Spot>();
    const at = (e: { clientX: number; clientY: number }): Spot => {
      const b = el.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top];
    };
    let moved = 0;
    let speed: Spot = [0, 0];
    let last = 0;
    let tap: { when: number; at: Spot } | null = null;
    let pinched = false;

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest("[data-off-map]")) return;
      stop();
      fingers.set(e.pointerId, at(e));
      if (fingers.size === 1) {
        moved = 0;
        pinched = false;
        speed = [0, 0];
      } else pinched = true;
    };
    const move = (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was || !view.current) return;
      const now = at(e);
      const others = [...fingers].filter(([id]) => id !== e.pointerId).map(([, spot]) => spot);
      const v = view.current;
      if (others.length === 0) {
        const [dx, dy] = [now[0] - was[0], now[1] - was[1]];
        moved += Math.hypot(dx, dy);
        if (moved < 5) return void fingers.set(e.pointerId, now);
        // Only once it is clearly a drag: before that, whatever is underneath may be about to be pressed.
        if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
        el.dataset.held = "";
        const ms = Math.max(1, e.timeStamp - last);
        speed = [speed[0] * 0.7 + (dx / ms) * 0.3, speed[1] * 0.7 + (dy / ms) * 0.3];
        set({ ...v, x: v.x - dx / v.k, y: v.y - dy / v.k });
      } else {
        const other = others[0];
        const [before, after] = [Math.hypot(was[0] - other[0], was[1] - other[1]), Math.hypot(now[0] - other[0], now[1] - other[1])];
        const [mx, my]: Spot = [(was[0] + other[0]) / 2, (was[1] + other[1]) / 2];
        const [nx, ny]: Spot = [(now[0] + other[0]) / 2, (now[1] + other[1]) / 2];
        const k = clamp({ ...v, k: v.k * (before > 8 ? after / before : 1) }).k;
        const [wx, wy] = toWorld(v, size.current, [mx, my]);
        set({ k, x: wx - (nx - size.current.w / 2) / k, y: wy - (ny - size.current.h / 2) / k });
        moved = 99;
      }
      last = e.timeStamp;
      fingers.set(e.pointerId, now);
    };
    const up = (e: PointerEvent) => {
      const spot = fingers.get(e.pointerId);
      if (!spot) return;
      fingers.delete(e.pointerId);
      if (fingers.size > 0) return;
      delete el.dataset.held;
      if (moved >= 5) {
        // The press that ends a drag is not a press on what happens to be there. Touch screens do not send one at all.
        const swallow = (c: Event) => (c.stopPropagation(), c.preventDefault());
        el.addEventListener("click", swallow, { capture: true, once: true });
        window.setTimeout(() => el.removeEventListener("click", swallow, { capture: true }), 40);
        if (!pinched && e.timeStamp - last < 60 && Math.hypot(...speed) > 0.25 && !calm()) {
          let [vx, vy] = speed.map((s) => Math.max(-2.4, Math.min(2.4, s))) as Spot;
          let before = performance.now();
          const glide = (now: number) => {
            const ms = Math.min(40, now - before);
            before = now;
            const v = view.current!;
            set({ ...v, x: v.x - (vx * ms) / v.k, y: v.y - (vy * ms) / v.k });
            const slower = 0.9948 ** ms;
            [vx, vy] = [vx * slower, vy * slower];
            if (Math.hypot(vx, vy) > 0.02) run.current.drift = requestAnimationFrame(glide);
          };
          run.current.drift = requestAnimationFrame(glide);
        }
        tap = null;
      } else if (e.pointerType === "touch" && !(e.target as Element).closest("button, a")) {
        if (tap && e.timeStamp - tap.when < 320 && Math.hypot(spot[0] - tap.at[0], spot[1] - tap.at[1]) < 28) {
          zoomBy(2, spot);
          tap = null;
        } else tap = { when: e.timeStamp, at: spot };
      }
    };
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest("[data-off-map]")) return;
      e.preventDefault();
      stop();
      const lines = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 240 : 1;
      zoomAt(Math.exp(-Math.max(-240, Math.min(240, e.deltaY * lines)) * (e.ctrlKey ? 0.01 : 0.0017)), at(e));
    };
    const twice = (e: MouseEvent) => {
      if ((e as PointerEvent).pointerType === "touch" || (e.target as Element).closest("button, a, [data-off-map]")) return;
      zoomBy(e.shiftKey ? 0.5 : 2, at(e));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("dblclick", twice);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dblclick", twice);
    };
  }, [box, clamp, set, stop, zoomAt, zoomBy, still]);

  const look = useMemo(() => ({ now: () => view.current, size: () => size.current, flyTo, zoomBy, fit, panBy }), [flyTo, zoomBy, fit, panBy]);
  return [look, level] as const;
}
/** For whoever wants to look somewhere else. */
export type Look = ReturnType<typeof useView>[0];
/** How close somebody is, and how much room there is. */
export type Level = NonNullable<ReturnType<typeof useView>[1]>;
