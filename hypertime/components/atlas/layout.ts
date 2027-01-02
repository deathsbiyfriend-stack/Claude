import type { Happening } from "@/lib/atlas/happening";
import type { Person } from "@/lib/atlas/people";
import { HAPPENINGS } from "@/lib/atlas/rules";
import { areaOf, boxOf, corners, CROWD, middle, spiral, type Geometry, type Spot } from "@/lib/atlas/shapes";

/** What stands where on the screen. Everything here is counted again when somebody comes closer or goes farther away, and never while they only look around. */
type Placed = { id: string; geometry: Geometry };
type Pinned = { id: string; at: Spot };
export type Group = { key: string; at: Spot; /** The places it stands for: several when they are too close together to tell apart. */ places: string[]; people: Person[]; happening: Happening[] };
/** One or two faces next to each other, or one for everybody. */
export type Stand = { group: Group; people: Person[]; crowd: boolean; dx: number; dy: number };
export type Journey = { key: string; from: Spot; to: Spot; people: Person[] };

/** As close as this, whoever is at an address stands at that address. */
export const AT_THE_DOOR = 1.15;
const REACH = 58;

export const spotsOf = (places: Placed[]) => new Map(places.map((p) => [p.id, middle(p.geometry)]));

/** On the way somewhere, as far as this map can show it. Somebody who crosses a city is simply in that city from farther away. */
export const travels = (p: Person) => p.mode === "IN_TRANSIT" && p.at !== p.to;

/** Who and what is together at every place, with neighbours counted as one when they would stand on each other’s feet. */
export function gather({ people, happening, spots, pins, loose, k }: { people: Person[]; happening: Happening[]; spots: Map<string, Spot>; pins: Map<string, Pinned>; loose: Spot; k: number }): Group[] {
  const groups = new Map<string, Group>();
  const at = (place: string | null | undefined, pin: string | null): [string, Spot, string[]] | null => {
    const door = k >= AT_THE_DOOR && pin ? pins.get(pin) : undefined;
    if (door) return [`pin:${door.id}`, door.at, place ? [place] : []];
    if (place === null) return ["somewhere", loose, []];
    const spot = place ? spots.get(place) : undefined;
    return spot ? [place!, spot, [place!]] : null;
  };
  const group = (found: [string, Spot, string[]]) => groups.get(found[0]) ?? groups.set(found[0], { key: found[0], at: found[1], places: found[2], people: [], happening: [] }).get(found[0])!;
  for (const p of people) {
    if (travels(p)) continue;
    const found = at(p.at, p.pin);
    if (found) group(found).people.push(p);
  }
  for (const h of happening) {
    const found = at(h.at, h.pinId);
    if (found) group(found).happening.push(h);
  }
  const kept: Group[] = [];
  const size = (g: Group) => g.people.length * 2 + g.happening.length;
  for (const g of [...groups.values()].sort((a, b) => size(b) - size(a) || a.key.localeCompare(b.key))) {
    const near = kept.find((o) => Math.hypot(o.at[0] - g.at[0], o.at[1] - g.at[1]) * k < REACH);
    if (!near) kept.push(g);
    else {
      near.people.push(...g.people);
      near.happening.push(...g.happening);
      near.places.push(...g.places.filter((id) => !near.places.includes(id)));
    }
  }
  return kept;
}

/** Up to two people stand side by side. From three on they are one group, with whoever is looking in front. */
export function stands(groups: Group[], mine: ReadonlySet<string>): Stand[] {
  return groups.flatMap((group): Stand[] => {
    if (group.people.length === 0) return [];
    const people = [...group.people].sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)) || Number(a.stale) - Number(b.stale));
    if (people.length >= CROWD) return [{ group, people, crowd: true, dx: 0, dy: 0 }];
    return people.map((p, i) => {
      const [dx, dy] = spiral(i, people.length, 30);
      return { group, people: [p], crowd: false, dx, dy };
    });
  });
}

/** Everybody on the way, together with whoever takes the same road. */
export function journeys(people: Person[], spots: Map<string, Spot>, loose: Spot): Journey[] {
  const found = new Map<string, Journey>();
  for (const p of people) {
    if (!travels(p)) continue;
    const spot = (id: string | null | undefined) => (id === null ? loose : id ? spots.get(id) : undefined);
    const to = spot(p.to) ?? p.edge ?? undefined;
    // Nobody knows where they set out from: they come in from the side.
    const from = spot(p.at) ?? (p.edge && spot(p.to) ? p.edge : to && ([Math.max(20, to[0] - 190), Math.max(20, to[1] - 130)] as Spot));
    if (!to || !from) continue;
    const key = `${from.join()}>${to.join()}`;
    (found.get(key) ?? found.set(key, { key, from, to, people: [] }).get(key)!).people.push(p);
  }
  return [...found.values()];
}
/** The way bends a little, always to the same side, so that there and back are two lines. */
export function bend([ax, ay]: Spot, [bx, by]: Spot): Spot {
  return [(ax + bx) / 2 + (by - ay) * 0.16, (ay + by) / 2 - (bx - ax) * 0.16];
}
export function along(from: Spot, to: Spot, t: number): Spot {
  const [cx, cy] = bend(from, to);
  const u = 1 - t;
  return [u * u * from[0] + 2 * u * t * cx + t * t * to[0], u * u * from[1] + 2 * u * t * cy + t * t * to[1]];
}

/** The most important thing going on gives the sign its colour. They come sorted that way. */
export const colorOf = (h: Happening) => h.color ?? HAPPENINGS[h.kind].color;

type Box = [number, number, number, number];
const clash = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

export const LABEL = { high: 18, drop: 13 };
/** The names there is room for. Cities somebody can enter come first, then wherever something is, then the largest. */
export function named<P extends Placed & { name: string; opens: unknown }>(places: P[], spots: Map<string, Spot>, busy: ReadonlySet<string>, k: number, groups: Group[] = []): Set<string> {
  // Nobody stands on a name.
  const taken: Box[] = groups.map(({ at: [x, y], people }) => {
    const half = people.length === 0 ? 15 : people.length === 1 ? 24 : 42;
    return [x * k - half, y * k - (people.length ? 52 : 38), x * k + half, y * k - (people.length ? 8 : 7)];
  });
  const shown = new Set<string>();
  const weight = (p: P) => (p.opens ? 4e6 : 0) + (busy.has(p.id) ? 2e6 : 0) + Math.min(1e6, areaOf(corners(p.geometry)));
  for (const p of [...places].sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name))) {
    const [x, y] = spots.get(p.id)!;
    const wide = p.name.length * 7.4 + 14;
    const box: Box = [x * k - wide / 2, y * k + LABEL.drop - LABEL.high / 2, x * k + wide / 2, y * k + LABEL.drop + LABEL.high / 2];
    if (taken.some((t) => clash(t, box))) continue;
    taken.push(box);
    shown.add(p.id);
  }
  return shown;
}

/** The addresses there is room for. The others are dots until somebody comes closer. */
export function addressed<P extends Pinned & { canon: boolean; name: string }>(pins: P[], k: number, always?: string): { signs: P[]; dots: P[] } {
  const signs: P[] = [];
  const dots: P[] = [];
  const grid = new Map<string, Spot[]>();
  const order = [...pins].sort((a, b) => Number(b.id === always) - Number(a.id === always) || Number(b.canon) - Number(a.canon));
  for (const p of order) {
    const [x, y] = [p.at[0] * k, p.at[1] * k];
    const [cx, cy] = [Math.floor(x / 34), Math.floor(y / 34)];
    const near = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => grid.get(`${cx + i},${cy + j}`) ?? []));
    if (near.some(([a, b]) => Math.hypot(a - x, b - y) < 34)) dots.push(p);
    else {
      signs.push(p);
      const cell = `${cx},${cy}`;
      (grid.get(cell) ?? grid.set(cell, []).get(cell)!).push([x, y]);
    }
  }
  return { signs, dots };
}

/** The stretch of map that several places take up together. */
export function around(shapes: Geometry[]) {
  const boxes = shapes.map((g) => boxOf(corners(g)));
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}
