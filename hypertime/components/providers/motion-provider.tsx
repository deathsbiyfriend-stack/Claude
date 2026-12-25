"use client";
import { MotionConfig, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { useViewer } from "../viewer-context";

/** "Reduced" in settings always reduces. Otherwise the device's own preference decides. */
export function MotionProvider({ children }: { children: ReactNode }) {
  const reduced = useViewer()?.settings.animationLevel === "reduced";
  return <MotionConfig reducedMotion={reduced ? "always" : "user"}>{children}</MotionConfig>;
}

/** For animation that Framer does not run, such as GSAP timelines. */
export function useCalm(): boolean {
  const device = useReducedMotion();
  return useViewer()?.settings.animationLevel === "reduced" || Boolean(device);
}
