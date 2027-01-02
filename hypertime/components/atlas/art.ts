import type { Art } from "@/lib/atlas/drawing";
import type { WorldPlan } from "@/lib/atlas/plan";
import type { Pictures } from "./paint";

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
export type Drawn = { art: Art; start?: WorldPlan["start"]; loose?: WorldPlan["loose"]; pictures: Pictures; /** When the photographs are there, if they took so long that the map went ahead without them. */ late?: Promise<Pictures> };
const NONE: Pictures = new Map();
const EMPTY: Drawn = { art: { ground: "void", layers: [] }, pictures: NONE };
/** As long as this a map waits for its photographs. Without them it is a drawing. */
const PATIENCE = 1600;
const have = new Map<string, Promise<Drawn>>();

const photograph = (src: string) =>
  new Promise<[string, HTMLImageElement] | null>((done) => {
    const img = new Image();
    img.onload = () => void img.decode().then(() => done([src, img]), () => done(null));
    img.onerror = () => done(null);
    img.src = src;
  });
async function withPictures(plan: WorldPlan): Promise<Drawn> {
  const from = plan.art.layers.flatMap((l) => (l.kind === "picture" ? [l.src] : []));
  const drawn = { art: plan.art, start: plan.start, loose: plan.loose, pictures: NONE };
  if (from.length === 0) return drawn;
  // All of them or none: land without its sea looks like a mistake.
  const all = Promise.all(from.map(photograph)).then((got): Pictures => (got.every((g) => g !== null) ? new Map(got) : NONE));
  const soon = await Promise.race([all, new Promise<null>((done) => setTimeout(() => done(null), PATIENCE))]);
  return soon ? { ...drawn, pictures: soon } : { ...drawn, late: all };
}
/** A world without a drawing is still a map: its places lie on a plain ground. */
export function drawingOf(key: string): Promise<Drawn> {
  const found = have.get(key) ?? (FILES[key]?.().then(withPictures) ?? Promise.resolve(EMPTY)).catch(() => (have.delete(key), EMPTY));
  have.set(key, found);
  return found;
}
