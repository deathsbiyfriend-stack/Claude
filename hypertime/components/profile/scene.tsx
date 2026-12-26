"use client";
import { useEffect, useRef } from "react";
import { useCalm } from "@/components/providers/motion-provider";
import { SCENES, toRgb, type SceneName } from "@/lib/scenes";
import { cn } from "@/lib/utils";

/** An animated scene filling its parent. It draws only while it is on screen, and holds still for people who asked for less motion. */
export function Scene({ scene, accent = null, sky = true, paused = false, className }: { scene: SceneName; accent?: string | null; sky?: boolean; paused?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calm = useCalm();
  // A ref, so pausing leaves the picture where it was instead of starting the scene again.
  const hold = useRef(paused);
  const wake = useRef<() => void>(() => {});
  useEffect(() => {
    hold.current = paused;
    wake.current();
  }, [paused]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { create, tint } = SCENES[scene];
    let draw: ReturnType<typeof create> | null = null;
    let [frame, last, clock, onScreen, width, height, ratio] = [0, 0, 0, false, 0, 0, 1];

    const paint = (dt: number) => {
      if (!draw) return;
      clock += dt;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, width, height);
      draw(ctx, clock, dt);
    };
    const tick = (now: number) => {
      // A long gap means the tab was away. Carry on from there instead of jumping.
      paint(last === 0 ? 0 : Math.min(0.05, (now - last) / 1000));
      last = now;
      frame = requestAnimationFrame(tick);
    };
    const update = () => {
      const run = onScreen && !calm && !hold.current;
      if (run && frame === 0) {
        last = 0;
        frame = requestAnimationFrame(tick);
      } else if (!run && frame !== 0) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    wake.current = update;

    const sized = new ResizeObserver(([entry]) => {
      const box = entry.contentRect;
      if (box.width === 0 || (box.width === width && box.height === height)) return;
      [width, height] = [box.width, box.height];
      ratio = Math.min(window.devicePixelRatio || 1, width > 900 ? 1.5 : 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      draw = create(width, height, toRgb(accent) ?? tint);
      paint(0);
    });
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    sized.observe(canvas);
    seen.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      sized.disconnect();
      seen.disconnect();
      wake.current = () => {};
    };
  }, [scene, accent, calm]);

  return <canvas ref={ref} data-scene={scene} aria-hidden className={cn("absolute inset-0 size-full", className)} style={sky ? { background: SCENES[scene].sky } : undefined} />;
}
