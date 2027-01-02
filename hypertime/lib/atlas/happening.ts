import type { Prisma } from "../../generated/prisma/client";
import { db } from "../db";
import { visibleThreads } from "../forum";
import { branchesAwake } from "../timeline/flag";
import { directory, placesOn, shownOn, type Directory } from "./directory";
import { ATLAS, DAY, type HappeningKind } from "./rules";

/**
 * What is going on, asked for fresh each time. A scene is on the map because it has a place and somebody wrote in it lately,
 * and it is gone the moment it is closed. Nothing has to be written down, kept in step or cleaned up. Only what a moderator
 * adds by hand has a row of its own.
 */
export type Happening = { id: string; kind: HappeningKind; title: string; about: string; at: string | null; /** The place itself, when the map shows its city. */ placeId: string; pinId: string | null; href: string | null; when: string; until: string | null; color: string | null; /** A moderator added it, and can take it down. */ byHand: boolean };

const MOST = 150;
const ago = (days: number, now: Date) => new Date(now.getTime() - days * DAY);
/** Scenes that are still going, in any of these places. */
export const goingOn = (places: string[], now = new Date()) => ({ locationRegionId: { in: places }, locked: false, lastPostAt: { gt: ago(ATLAS.threadDays, now) }, AND: [visibleThreads(null)] }) satisfies Prisma.ThreadWhereInput;
const FIGHT = { status: "ACTIVE", kind: { in: ["BOSS", "SKIRMISH"] } } satisfies Prisma.EncounterWhereInput;
const cut = (text: string, most = 160) => (text.length > most ? `${text.slice(0, most - 1).replace(/\s+\S*$/, "")}…` : text);

/** Everything going on in these places, with `where` saying how each of them shows. */
export async function happeningIn(places: string[], where: (placeId: string) => string | null | undefined, now = new Date()): Promise<Happening[]> {
  const [threads, events, notes] = await Promise.all([
    db.thread.findMany({
      where: goingOn(places, now), orderBy: { lastPostAt: "desc" }, take: MOST,
      select: { id: true, title: true, lastPostAt: true, locationRegionId: true, locationPinId: true, encounters: { where: FIGHT, take: 1, select: { kind: true } }, _count: { select: { posts: { where: { moderationStatus: "APPROVED" } } } }, cast: { where: { leftAt: null }, orderBy: { lastPostAt: "desc" }, take: 4, select: { character: { select: { name: true, alias: true } } } } },
    }),
    db.timelineEvent.findMany({
      where: { locationRegionId: { in: places }, moderationStatus: "APPROVED", OR: [{ type: { not: "FLASHPOINT" }, branchId: null, createdAt: { gt: ago(ATLAS.eventDays, now) } }, ...(branchesAwake() ? [{ type: "FLASHPOINT" as const, spawnedBranch: { archived: false } }] : [])] },
      orderBy: { createdAt: "desc" }, take: MOST, select: { id: true, title: true, description: true, type: true, threadId: true, createdAt: true, locationRegionId: true },
    }),
    db.mapIncident.findMany({ where: { regionId: { in: places }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, orderBy: { createdAt: "desc" }, take: MOST }),
  ]);
  const scenes = threads.map((t): Happening => {
    const fight = t.encounters[0]?.kind;
    const who = t.cast.map(({ character: c }) => c.alias || c.name);
    return { id: t.id, kind: fight ? "BOSS" : "THREAD", title: t.title, about: [fight === "BOSS" ? "A boss fight is going on." : fight ? "A skirmish is going on." : null, who.length ? `With ${new Intl.ListFormat("en-GB").format(who)}.` : null].filter(Boolean).join(" "), at: where(t.locationRegionId!) ?? null, placeId: t.locationRegionId!, pinId: t.locationPinId, href: `/threads/${t.id}`, when: t.lastPostAt.toISOString(), until: null, color: null, byHand: false };
  });
  // A scene and the event it tells are one thing going on, not two.
  const told = new Set(threads.map((t) => t.id));
  const history = events.filter((e) => e.type === "FLASHPOINT" || !e.threadId || !told.has(e.threadId)).map((e): Happening => ({ id: e.id, kind: e.type === "FLASHPOINT" ? "CRISIS" : "EVENT", title: e.title, about: cut(e.description.replace(/[*_#>[\]]/g, "")), at: where(e.locationRegionId!) ?? null, placeId: e.locationRegionId!, pinId: null, href: `/timeline#event-${e.id}`, when: e.createdAt.toISOString(), until: null, color: null, byHand: false }));
  const byHand = notes.map((n): Happening => ({ id: n.id, kind: n.kind === "CRISIS" ? "CRISIS" : "CUSTOM", title: n.title, about: n.about, at: where(n.regionId) ?? null, placeId: n.regionId, pinId: null, href: n.threadId ? `/threads/${n.threadId}` : null, when: n.createdAt.toISOString(), until: n.expiresAt?.toISOString() ?? null, color: n.color, byHand: true }));
  const first: Record<HappeningKind, number> = { CRISIS: 0, BOSS: 1, CUSTOM: 2, THREAD: 3, EVENT: 4 };
  return [...scenes, ...history, ...byHand].sort((a, b) => first[a.kind] - first[b.kind] || b.when.localeCompare(a.when));
}

export async function happeningOn(world: string, now = new Date()) {
  const dir = await directory();
  return happeningIn(openPlaces(dir, world), (id) => shownOn(dir, world, id), now);
}
/** What lies on a map, without the places that are hidden on it just now and what is in them. */
export const openPlaces = (dir: Directory, world: string) =>
  placesOn(dir, world).filter((id) => {
    const at = shownOn(dir, world, id);
    return at === null || !dir.place.get(at!)!.isHidden;
  });
