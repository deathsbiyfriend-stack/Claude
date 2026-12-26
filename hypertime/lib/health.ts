import { readFileSync } from "node:fs";
import { PerformanceObserver } from "node:perf_hooks";

/**
 * Notices when the whole server stops for a moment, and what it was doing. Nothing else can tell a slow
 * page from a host that gave this process no time to run. Shown at /api/health, and only ever numbers.
 */

type Freeze = { at: string; ms: number; working: number; cleaning: number; diskReads: number; heldBack: number };
type Health = { freezes: Freeze[]; worst: number; count: number };

const store = globalThis as unknown as { hypertimeHealth?: Health };
export const health = (): Health => (store.hypertimeHealth ??= { freezes: [], worst: 0, count: 0 });

const file = (...paths: string[]) => {
  for (const path of paths)
    try {
      return readFileSync(path, "utf8");
    } catch {}
  return "";
};
const number = (text: string) => (/^\d+/.test(text) ? Number.parseInt(text, 10) : null);

/** How long the host has held this container back for using more than its share of the processor. */
const heldBack = () => Number(file("/sys/fs/cgroup/cpu.stat").match(/throttled_usec (\d+)/)?.[1] ?? 0) / 1000;

export function container() {
  const mb = (n: number | null) => (n === null ? null : Math.round(n / 1048576));
  return {
    limitMb: mb(number(file("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"))),
    usedMb: mb(number(file("/sys/fs/cgroup/memory.current", "/sys/fs/cgroup/memory/memory.usage_in_bytes"))),
    swappedMb: mb(number(file("/sys/fs/cgroup/memory.swap.current"))),
    cpu: file("/sys/fs/cgroup/cpu.max").trim() || null,
    heldBackMs: Math.round(heldBack()),
  };
}

const EVERY = 250;

export function watchHealth() {
  const seen = health();
  let cleaning = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) cleaning += entry.duration;
  }).observe({ entryTypes: ["gc"] });

  const read = () => ({ time: performance.now(), cpu: process.cpuUsage(), reads: process.resourceUsage().majorPageFault, held: heldBack(), cleaning });
  let last = read();
  setInterval(() => {
    const now = read();
    const ms = Math.round(now.time - last.time - EVERY);
    if (ms > 400) {
      const spent = (now.cpu.user + now.cpu.system - last.cpu.user - last.cpu.system) / 1000;
      seen.freezes.push({ at: new Date().toISOString(), ms, working: Math.round(spent), cleaning: Math.round(now.cleaning - last.cleaning), diskReads: now.reads - last.reads, heldBack: Math.round(now.held - last.held) });
      if (seen.freezes.length > 40) seen.freezes.shift();
      seen.worst = Math.max(seen.worst, ms);
      seen.count++;
    }
    last = now;
  }, EVERY).unref();
}
