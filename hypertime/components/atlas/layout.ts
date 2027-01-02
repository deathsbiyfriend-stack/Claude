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

/** From far away everybody is smaller, so that the world does not vanish behind them. */
export const sizeAt = (k: number) => Math.round(Math.min(1, Math.max(0.62, 0.5 + k * 0.85)) * 20) / 20;
/** From this size on there is only room for what matters most. */
const FAR = 0.78;

type Box = [number, number, number, number];
const clash = (a: Box, b: Box, room = 0) => a[0] < b[2] + room && a[2] > b[0] - room && a[1] < b[3] + room && a[3] > b[1] - room;

/** How a group stands, before it is made smaller: who of it is to be seen, where its sign goes, and the room all of it takes up around its spot. */
export function posture(people: number, signs: number, size: number): { crowd: boolean; faces: number; sign: Spot; box: Box } {
  const crowd = people >= (size < 0.9 ? 2 : CROWD);
  const faces = Math.min(people, size < FAR ? 2 : 3);
  const half = people === 0 ? 0 : crowd ? 13 + faces * 9.5 : people === 1 ? 24 : 50;
  const sign: Spot = people === 0 ? [0, -20] : [half + 3, -47];
  const box: Box = people === 0 ? [-18, -38, 18, -3] : [-half, people === 2 && !crowd ? -64 : -53, half + (crowd ? 9 : 0), -3];
  if (signs > 0 && people > 0) [box[1], box[2]] = [Math.min(box[1], sign[1] - 18), sign[0] + 18];
  if (signs > 1) box[2] += 7;
  return { crowd, faces, sign, box };
}
const takes = (g: Group, k: number, size: number): Box => {
  const { box } = posture(g.people.length, g.happening.length, size);
  const [x, y] = [g.at[0] * k, g.at[1] * k];
  return [x + box[0] * size, y + box[1] * size, x + box[2] * size, y + box[3] * size];
};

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
  const scale = sizeAt(k);
  // From close by they may stand a little in front of each other before they are counted as one.
  const slack = k < 1 ? -4 : -12;
  const many = (g: Group) => g.people.length * 2 + g.happening.length;
  // Whoever has the most stays where they are, and takes in everybody they would stand in front of. That makes them wider, so it is looked at again.
  let kept = [...groups.values()].sort((a, b) => many(b) - many(a) || a.key.localeCompare(b.key));
  for (let before = -1; before !== kept.length; ) {
    before = kept.length;
    const next: { group: Group; box: Box }[] = [];
    for (const g of kept) {
      const box = takes(g, k, scale);
      const near = next.find((o) => clash(o.box, box, slack));
      if (!near) next.push({ group: g, box });
      else {
        near.group.people.push(...g.people);
        near.group.happening.push(...g.happening);
        near.group.places.push(...g.places.filter((id) => !near.group.places.includes(id)));
        near.box = takes(near.group, k, scale);
      }
    }
    kept = next.map((n) => n.group);
  }
  // The most important thing going on gives the sign its colour and its picture.
  const rank = Object.keys(HAPPENINGS);
  for (const g of kept) g.happening.sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind));
  return kept;
}

/** Up to two people stand side by side. From three on they are one group, with whoever is looking in front, and from far away two are one as well. */
export function stands(groups: Group[], mine: ReadonlySet<string>, k = 1): Stand[] {
  const size = sizeAt(k);
  return groups.flatMap((group): Stand[] => {
    if (group.people.length === 0) return [];
    const people = [...group.people].sort((a, b) => Number(mine.has(b.id)) - Number(mine.has(a.id)) || Number(a.stale) - Number(b.stale));
    if (posture(people.length, 0, size).crowd) return [{ group, people, crowd: true, dx: 0, dy: 0 }];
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

const LABEL = { high: 18, drop: 13 };
type Names = Map<string, Spot>;
/** The names there is room for, and on which side of its place each of them fits. Cities somebody can enter come first, then wherever something is, then the largest. */
export function named<P extends Placed & { name: string; opens: unknown }>(places: P[], spots: Map<string, Spot>, busy: ReadonlySet<string>, k: number, groups: Group[] = []): Names {
  const size = sizeAt(k);
  // Nobody stands on a name.
  const taken: Box[] = groups.map((g) => takes(g, k, size));
  // What is written right below them says where they are.
  const feet: Box[] = groups.map((g, i) => [taken[i][0], taken[i][3], 2 * g.at[0] * k - taken[i][0], taken[i][3] + 24]);
  const shown: Names = new Map();
  // Where the most is going on, the name is what somebody looks for first.
  const going = new Map(groups.map((g) => [g.places[0], Math.min(60, g.people.length * 2 + g.happening.length)]));
  // Whoever stands together carries the name of the place most of them are in, before that of any other.
  const host = new Map(groups.flatMap((g) => g.places.map((id) => [id, g.places[0]])));
  const weight = (p: P) => (p.opens ? 4e6 : 0) + (busy.has(p.id) ? 2e6 : 0) + (going.get(p.id) ?? 0) * 5e4 + Math.min(1e6, areaOf(corners(p.geometry)));
  for (const p of [...places].sort((a, b) => weight(b) - weight(a) || a.name.localeCompare(b.name))) {
    const { w, h } = around([p.geometry]);
    // A dot has no name of its own from far away, unless there is something to see.
    if (size < FAR && !p.opens && !busy.has(p.id) && Math.max(w, h) * k < 44) continue;
    const [x, y] = spots.get(p.id)!;
    // So a neighbour only gets to write its own name once theirs is there, and never in that spot.
    const beside = groups.findIndex((g, i) => !g.places.includes(p.id) && x * k > taken[i][0] - 6 && x * k < taken[i][2] + 6 && y * k > taken[i][1] && y * k < taken[i][3] + 26);
    const first = host.get(p.id) ?? groups[beside]?.places[0];
    if (first && first !== p.id && !shown.has(first)) continue;
    const wide = p.name.length * 7.4 + (p.opens ? 24 : 14);
    const aside = wide / 2 + 6;
    const reach = Math.min(25, (h / 2) * k);
    const under = "r" in p.geometry ? Math.max(LABEL.drop, reach + 9) : LABEL.drop;
    const own = host.get(p.id) === p.id ? groups.findIndex((g) => g.places[0] === p.id) : -1;
    // Whoever has people on top goes a little to the side, or over their heads, before it goes without a name.
    const moved: Spot[] = own < 0 ? [] : [[-wide * 0.42, LABEL.drop], [wide * 0.42, LABEL.drop], [0, taken[own][1] - y * k - 8]];
    const sides: Spot[] = [[0, under], [0, LABEL.drop], ...moved, [0, -reach - 11], [aside, 0], [-aside, 0]];
    for (const [dx, dy] of sides) {
      const box: Box = [x * k + dx - wide / 2, y * k + dy - LABEL.high / 2, x * k + dx + wide / 2, y * k + dy + LABEL.high / 2];
      if (taken.some((t, i) => clash(t, box, i < groups.length ? -6 : 0)) || feet.some((f, i) => groups[i].places[0] !== p.id && clash(f, box, -4))) continue;
      taken.push(box);
      shown.set(p.id, [dx, dy]);
      break;
    }
  }
  return shown;
}
/** Where faces, signs and names already are, for whatever comes after them. */
export const occupied = (groups: Group[], names: Names, places: (Placed & { name: string })[], spots: Map<string, Spot>, k: number): Box[] => [
  ...groups.map((g) => takes(g, k, sizeAt(k))),
  ...places.flatMap((p): Box[] => {
    const side = names.get(p.id);
    if (!side) return [];
    const [[x, y], wide] = [spots.get(p.id)!, p.name.length * 7.4 + 14];
    return [[x * k + side[0] - wide / 2, y * k + side[1] - LABEL.high / 2, x * k + side[0] + wide / 2, y * k + side[1] + LABEL.high / 2]];
  }),
];

/** The addresses there is room for. The others are dots until somebody comes closer, and from far away there are none. */
export function addressed<P extends Pinned & { canon: boolean; name: string }>(pins: P[], k: number, always?: string, taken: Box[] = []): { signs: P[]; dots: P[] } {
  const signs: P[] = [];
  const dots: P[] = [];
  const grid = new Map<string, Spot[]>();
  const order = [...pins].sort((a, b) => Number(b.id === always) - Number(a.id === always) || Number(b.canon) - Number(a.canon));
  for (const p of order) {
    if (sizeAt(k) < FAR && p.id !== always) continue;
    const [x, y] = [p.at[0] * k, p.at[1] * k];
    const [cx, cy] = [Math.floor(x / 34), Math.floor(y / 34)];
    const near = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => grid.get(`${cx + i},${cy + j}`) ?? []));
    const own: Box = [x - 15, y - 15, x + 15, y + 15];
    if (p.id !== always && (near.some(([a, b]) => Math.hypot(a - x, b - y) < 34) || taken.some((t) => clash(t, own, -3)))) dots.push(p);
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
