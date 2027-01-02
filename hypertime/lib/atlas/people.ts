import type { Prisma } from "../../generated/prisma/client";
import { db } from "../db";
import { ON_SHOW } from "../npcs/filters";
import { byPlace } from "../teams";
import { directory, doorOf, placeName, placesOn, shownOn, type Directory } from "./directory";
import { isStale, type Mode } from "./rules";
import { middle, type Spot } from "./shapes";

/** Somebody as one map shows them. */
export type Person = {
  id: string; name: string; face: string | null; npc: boolean; userId: string; team: string | null; mode: Mode;
  /** The place on this map. Null is somewhere in here, and undefined somewhere else. */
  at?: string | null; pin: string | null; place: string | null;
  to?: string | null; toPlace: string | null;
  /** Where the way in or out of this map leads over its edge. */
  edge: Spot | null;
  since: string; stale: boolean;
};

export const personSelect = {
  characterId: true, mode: true, regionId: true, pinId: true, toRegionId: true, movedAt: true, pin: { select: { name: true } },
  character: { select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true, userId: true, memberships: { orderBy: byPlace, take: 1, where: { place: 0 }, select: { faction: { select: { slug: true } } } } } },
} satisfies Prisma.CharacterPresenceSelect;
type Row = Prisma.CharacterPresenceGetPayload<{ select: typeof personSelect }>;

/** The direction from one world to a place outside it, as it is on the map of Earth, followed to the edge of this one. */
export function edgeTowards(dir: Directory, world: string, placeId: string): Spot {
  const here = dir.world.get(world)!;
  const spot = (id: string | null | undefined) => (id && dir.place.get(id) ? middle(dir.place.get(id)!.geometry) : null);
  const top = here.parentKey ?? world;
  const from = spot(doorOf(dir, world)?.id) ?? [here.width / 2, here.height / 2];
  const to = spot(shownOn(dir, top, placeId)) ?? [from[0], from[1] - 1];
  const [dx, dy] = [to[0] - from[0] || 0.001, to[1] - from[1] || 0.001];
  const reach = Math.min(here.width / 2 / Math.abs(dx), here.height / 2 / Math.abs(dy));
  return [Math.round(here.width / 2 + dx * reach), Math.round(here.height / 2 + dy * reach)];
}

export function asPerson(dir: Directory, world: string, { character: c, ...p }: Row, now = Date.now()): Person {
  const travels = p.mode === "IN_TRANSIT";
  const at = shownOn(dir, world, p.regionId);
  const to = travels ? shownOn(dir, world, p.toRegionId) : undefined;
  const away = travels && (at === undefined ? p.regionId : to === undefined ? p.toRegionId : null);
  return {
    id: c.id, name: c.alias || c.name, face: c.portraitUrl, npc: c.isNpc, userId: c.userId, team: c.memberships[0]?.faction.slug ?? null, mode: p.mode as Mode,
    at, pin: p.pinId, place: placeName(dir, p.regionId, p.pin?.name), to, toPlace: travels ? placeName(dir, p.toRegionId) : null,
    edge: away ? edgeTowards(dir, world, away) : null, since: p.movedAt.toISOString(), stale: isStale(p.mode, p.movedAt, now),
  };
}

/** Everybody on this map, whoever moved last first. Nobody is on a map in a place that is hidden there. */
export async function peopleOn(world: string): Promise<Person[]> {
  const dir = await directory();
  const places = placesOn(dir, world);
  const rows = await db.characterPresence.findMany({
    where: { character: { ...ON_SHOW, droppedAt: null }, OR: [{ mode: { in: ["HOME", "CURRENT"] }, regionId: { in: places } }, { mode: "IN_TRANSIT", OR: [{ regionId: { in: places } }, { toRegionId: { in: places } }] }] },
    orderBy: { movedAt: "desc" }, take: 2000, select: personSelect,
  });
  const hidden = (id: string | null | undefined) => !!id && dir.place.get(id)!.isHidden;
  return rows.map((r) => asPerson(dir, world, r)).filter((p) => !hidden(p.at) && !hidden(p.to));
}

/** Who holds each place of one map, as it was counted last. */
export async function controlOn(world: string): Promise<Record<string, string | null>> {
  const dir = await directory();
  return Object.fromEntries((dir.world.get(world)?.places ?? []).filter((p) => p.kind === "PLACE").map((p) => [p.id, p.controllingFaction]));
}
