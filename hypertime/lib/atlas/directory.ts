import type { Prisma } from "../../generated/prisma/client";
import { db, type Tx } from "../db";
import type { Geometry } from "./shapes";

/** Every world and every place, in memory. They change only when a moderator changes them, and everything on the maps needs them. */
const select = {
  id: true, key: true, name: true, about: true, parentKey: true, width: true, height: true,
  regions: { orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, slug: true, name: true, about: true, geometry: true, color: true, kind: true, opensKey: true, controllingFaction: true, controlLocked: true, isHidden: true, isCanon: true } },
} satisfies Prisma.MapWorldSelect;
type WorldRow = Prisma.MapWorldGetPayload<{ select: typeof select }>;
export type Place = Omit<WorldRow["regions"][number], "geometry"> & { geometry: Geometry; world: string };
export type World = Omit<WorldRow, "regions"> & { places: Place[] };
export type Directory = { worlds: World[]; world: Map<string, World>; place: Map<string, Place> };

// The pages, the API and the bot are built apart from each other, but they all run in one process.
const shelf = globalThis as unknown as { atlas?: { at: number; directory: Promise<Directory> } };
const KEEP = 20_000;

async function read(tx: Tx | typeof db): Promise<Directory> {
  const rows = await tx.mapWorld.findMany({ orderBy: { order: "asc" }, select });
  const worlds = rows.map(({ regions, ...w }) => ({ ...w, places: regions.map((r) => ({ ...r, geometry: r.geometry as Geometry, world: w.key })) }));
  return { worlds, world: new Map(worlds.map((w) => [w.key, w])), place: new Map(worlds.flatMap((w) => w.places.map((p) => [p.id, p] as const))) };
}
export function directory(): Promise<Directory> {
  if (!shelf.atlas || Date.now() - shelf.atlas.at > KEEP) {
    const found = read(db);
    shelf.atlas = { at: Date.now(), directory: found };
    found.catch(() => (shelf.atlas = undefined));
  }
  return shelf.atlas.directory;
}
export const forgetDirectory = () => void (shelf.atlas = undefined);

/** The place on the map above that leads into this world: Gotham City on the map of Earth. */
export const doorOf = (dir: Directory, key: string) => {
  const world = dir.world.get(key);
  return (world?.parentKey && dir.world.get(world.parentKey)?.places.find((p) => p.opensKey === key)) || null;
};

/**
 * Where a place shows on one map: itself, or the door of the city it is in. Null means somewhere in here, without anybody
 * knowing where: on the map of Gotham, that is whoever is only said to be in Gotham City. Undefined means not on this map.
 */
export function shownOn(dir: Directory, world: string, placeId: string | null | undefined): string | null | undefined {
  let place = placeId ? dir.place.get(placeId) : undefined;
  if (!place) return undefined;
  if (place.opensKey === world) return null;
  for (let steps = 0; place && steps < 4; steps++) {
    if (place.world === world) return place.id;
    place = doorOf(dir, place.world) ?? undefined;
  }
  return undefined;
}

/** Every place whose people, threads and events belong on this map. */
export const placesOn = (dir: Directory, world: string) => [...dir.place.values()].filter((p) => shownOn(dir, world, p.id) !== undefined).map((p) => p.id);
/** The place, and everything in the world behind it. */
export const within = (dir: Directory, placeId: string) => {
  const place = dir.place.get(placeId);
  return place ? [placeId, ...(place.opensKey ? (dir.world.get(place.opensKey)?.places ?? []).map((p) => p.id) : [])] : [];
};
/** Whether somebody who is in one place is also in the other: The Narrows is in Gotham City, and not the other way round. */
export const isIn = (dir: Directory, here: string | null | undefined, there: string) => !!here && within(dir, there).includes(here);

/** "The Narrows, Gotham City" */
export function placeName(dir: Directory, placeId: string | null | undefined, pin?: string | null) {
  const place = placeId ? dir.place.get(placeId) : undefined;
  if (!place) return null;
  const world = dir.world.get(place.world)!;
  const names = [pin && pin !== place.name ? pin : null, place.name, world.parentKey && world.name !== place.name ? world.name : null];
  return names.filter(Boolean).join(", ");
}
export const placeHref = (place: { world: string; slug: string }) => `/maps/${place.world}/${place.slug}`;
/** A place as a page or a badge shows it. */
export type PlaceTag = { id: string; name: string; href: string };
export const placeTag = (dir: Directory, placeId: string | null | undefined, pin?: string | null): PlaceTag | null => {
  const place = placeId ? dir.place.get(placeId) : undefined;
  return place && !place.isHidden ? { id: place.id, name: placeName(dir, place.id, pin)!, href: placeHref(place) } : null;
};
