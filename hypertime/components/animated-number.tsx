"use client";
import { animate, useMotionValue, useMotionValueEvent } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useCalm } from "./providers/motion-provider";

/** Springs from the old value to the new one. The first render is already the real number. */
export function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const calm = useCalm();
  const ref = useRef<HTMLSpanElement>(null);
  // React must not own this text once the spring starts writing to it, so it keeps its first value.
  const [first] = useState(value);
  const shown = useMotionValue(value);
  useMotionValueEvent(shown, "change", (v) => {
    if (ref.current) ref.current.textContent = String(Math.round(v));
  });
  useEffect(() => {
    if (calm) {
      shown.set(value);
      return;
    }
    const controls = animate(shown, value, { type: "spring", stiffness: 260, damping: 26 });
    return () => controls.stop();
  }, [value, calm, shown]);
  return (
    <span className={className}>
      <span aria-hidden ref={ref}>
        {first}
      </span>
      <span className="sr-only">{value}</span>
    </span>
  );
}
