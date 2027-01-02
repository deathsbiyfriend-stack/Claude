import type { Art } from "@/lib/atlas/drawing";
import type { WorldPlan } from "@/lib/atlas/plan";

/** The drawing of one world. Each of them is a file of its own, so that nobody downloads Apokolips to look at Gotham. */
const FILES: Record<string, () => Promise<WorldPlan>> = {
  earth: () => import("@/lib/atlas/worlds/earth").then((m) => m.earth),
  gotham: () => import("@/lib/atlas/worlds/gotham").then((m) => m.gotham),
  metropolis: () => import("@/lib/atlas/worlds/metropolis").then((m) => m.metropolis),
  themyscira: () => import("@/lib/atlas/worlds/themyscira").then((m) => m.themyscira),
  atlantis: () => import("@/lib/atlas/worlds/atlantis").then((m) => m.atlantis),
  watchtower: () => import("@/lib/atlas/worlds/watchtower").then((m) => m.watchtower),
  fortress: () => import("@/lib/atlas/worlds/fortress").then((m) => m.fortress),
  oa: () => import("@/lib/atlas/worlds/oa").then((m) => m.oa),
  "new-genesis": () => import("@/lib/atlas/worlds/new-genesis").then((m) => m.newGenesis),
  apokolips: () => import("@/lib/atlas/worlds/apokolips").then((m) => m.apokolips),
};
export type Drawn = { art: Art; start?: WorldPlan["start"]; loose?: WorldPlan["loose"] };
const EMPTY: Drawn = { art: { ground: "void", layers: [] } };
const have = new Map<string, Promise<Drawn>>();
/** A world without a drawing is still a map: its places lie on a plain ground. */
export function drawingOf(key: string): Promise<Drawn> {
  const found = have.get(key) ?? (FILES[key]?.() ?? Promise.resolve(EMPTY)).catch(() => (have.delete(key), EMPTY));
  have.set(key, found);
  return found;
}
