import { db } from "../db";
import { directory, placeName, placesOn, shownOn } from "./directory";
import type { Happening } from "./happening";
import type { Person } from "./people";
import { INDEPENDENT, whoHolds } from "./rules";
import { byPlace } from "../teams";

/** The years the maps can go back to, each with the era it is in. The last one is now. */
export async function yearsOf() {
  const eras = await db.timelineEra.findMany({ orderBy: { order: "asc" }, select: { id: true, name: true, color: true, startYear: true, endYear: true, protected: true } });
  return { eras, last: Math.max(0, ...eras.map((e) => e.endYear)) };
}
export type Years = Awaited<ReturnType<typeof yearsOf>>;

export type Past = { year: number; era: { name: string; color: string; startYear: number; endYear: number } | null; people: Person[]; happening: Happening[]; control: Record<string, string | null> };

/**
 * One map as it was in some year, told by the Time Stream: what happened in that era is where it happened, whoever took
 * part is there with it, and their teams hold the place. Nothing of this is kept anywhere.
 */
export async function pastOn(world: string, year: number): Promise<Past> {
  const [dir, { eras }] = await Promise.all([directory(), yearsOf()]);
  const era = eras.find((e) => e.startYear <= year && year <= e.endYear) ?? null;
  const events = era
    ? await db.timelineEvent.findMany({ where: { eraId: era.id, branchId: null, type: { not: "FLASHPOINT" }, moderationStatus: "APPROVED", locationRegionId: { in: placesOn(dir, world) } }, orderBy: { sortOrder: "asc" }, take: 300, select: { id: true, title: true, description: true, dateLabel: true, type: true, characterIds: true, faction: true, locationRegionId: true, createdAt: true } })
    : [];
  const cast = new Map((await db.character.findMany({ where: { id: { in: [...new Set(events.flatMap((e) => e.characterIds))] } }, select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true, userId: true, memberships: { orderBy: byPlace, take: 1, where: { place: 0 }, select: { faction: { select: { slug: true } } } } } })).map((c) => [c.id, c]));
  const people = new Map<string, Person>();
  const teams = new Map<string, Map<string, Set<string>>>();
  for (const e of events) {
    const at = shownOn(dir, world, e.locationRegionId) ?? null;
    for (const id of e.characterIds) {
      const c = cast.get(id);
      if (!c) continue;
      const team = c.memberships[0]?.faction.slug ?? null;
      // Somebody who was in several places that era stands where they were last.
      people.set(id, { id, name: c.alias || c.name, face: c.portraitUrl, npc: c.isNpc, userId: c.userId, team, mode: "CURRENT", at, pin: null, place: placeName(dir, e.locationRegionId), toPlace: null, edge: null, since: e.createdAt.toISOString(), stale: false });
      if (!at) continue;
      const here = teams.get(at) ?? teams.set(at, new Map()).get(at)!;
      const key = team ?? INDEPENDENT;
      (here.get(key) ?? here.set(key, new Set()).get(key)!).add(id);
    }
  }
  return {
    year,
    era: era && { name: era.name, color: era.color, startYear: era.startYear, endYear: era.endYear },
    people: [...people.values()],
    happening: events.map((e) => ({ id: e.id, kind: "EVENT", title: e.title, about: [e.dateLabel, e.description.replace(/[*_#>[\]]/g, "").slice(0, 160)].filter(Boolean).join(". "), at: shownOn(dir, world, e.locationRegionId) ?? null, placeId: e.locationRegionId!, pinId: null, href: `/timeline#event-${e.id}`, when: e.createdAt.toISOString(), until: null, color: null, byHand: false })),
    control: Object.fromEntries((dir.world.get(world)?.places ?? []).filter((p) => p.kind === "PLACE").map((p) => [p.id, whoHolds(new Map([...(teams.get(p.id) ?? [])].map(([team, who]) => [team, who.size])))])),
  };
}
