"use client";
import { useSyncExternalStore } from "react";

let waiting = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

/** Shows the bar until the function it returns is called. */
export function loading() {
  waiting++;
  tell();
  return () => {
    waiting--;
    tell();
  };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** A line along the top that shows a tap was noticed. It waits a moment, so a quick page never shows it. */
export function ProgressBar() {
  const on = useSyncExternalStore(subscribe, () => waiting > 0, () => false);
  return on ? <div role="progressbar" aria-label="Loading the page" className="nav-progress" /> : null;
}
