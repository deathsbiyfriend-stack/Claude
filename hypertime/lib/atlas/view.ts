import { onShelf } from "../comics/access";
import { db } from "../db";
import { visibleThreads } from "../forum";
import { ON_SHOW } from "../npcs/filters";
import { isMod, type Viewer } from "../roles";
import { byPlace } from "../teams";
import { directory, isIn, placeHref, placeName, shownOn, within, type Directory, type Place } from "./directory";
import { goingOn, happeningIn, happeningOn } from "./happening";
import { yearsOf } from "./past";
import { controlOn, peopleOn, personSelect, asPerson } from "./people";
import { pinsOn } from "./pins";
import { asWhere, myPeople, NOWHERE } from "./presence";
import { INDEPENDENT, type HappeningKind, type Mode, type Whereabouts } from "./rules";
import { middle, type Geometry } from "./shapes";

/** What the pages and the API hand to the browser. */
export type PlaceView = { id: string; slug: string; name: string; about: string; geometry: Geometry; color: string; kind: "PLACE" | "ZONE"; opens: { key: string; name: string } | null; hidden: boolean; locked: boolean; canon: boolean };
export type WorldView = { key: string; name: string; about: string; parent: { key: string; name: string } | null; width: number; height: number; places: PlaceView[] };
export type TeamView = { slug: string; name: string; color: string };

const placeView = (dir: Directory, p: Place): PlaceView => ({ id: p.id, slug: p.slug, name: p.name, about: p.about, geometry: p.geometry, color: p.color, kind: p.kind as PlaceView["kind"], opens: p.opensKey && dir.world.has(p.opensKey) ? { key: p.opensKey, name: dir.world.get(p.opensKey)!.name } : null, hidden: p.isHidden, locked: p.controlLocked, canon: p.isCanon });
/** A place that is hidden shows only to the staff, who can bring it back. */
export function worldView(dir: Directory, key: string, viewer: Pick<Viewer, "role"> | null): WorldView | null {
  const w = dir.world.get(key);
  if (!w) return null;
  const parent = w.parentKey ? dir.world.get(w.parentKey) : null;
  return { key: w.key, name: w.name, about: w.about, parent: parent ? { key: parent.key, name: parent.name } : null, width: w.width, height: w.height, places: w.places.filter((p) => !p.isHidden || isMod(viewer)).map((p) => placeView(dir, p)) };
}
export const worldList = (dir: Directory) => dir.worlds.map((w) => ({ key: w.key, name: w.name, about: w.about, parent: w.parentKey, places: w.places.length }));

export const listTeams = (): Promise<TeamView[]> => db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true, color: true } });

/** Everything one map needs to open. What changes by the minute can be asked for again on its own. */
export async function atlasView(key: string, viewer: Viewer | null) {
  const dir = await directory();
  const world = worldView(dir, key, viewer);
  if (!world) return null;
  const [pins, people, happening, control, teams, years, mine] = await Promise.all([pinsOn(dir.world.get(key)!.id, viewer), peopleOn(key), happeningOn(key), controlOn(key), listTeams(), yearsOf(), viewer ? myPeople(viewer.id) : []]);
  return { world, worlds: worldList(dir), pins, people, happening, control, teams, years, mine };
}
export type AtlasView = NonNullable<Awaited<ReturnType<typeof atlasView>>>;

/** Every place, for the lists that forms offer, each with its world and its addresses. */
export async function placeChoices() {
  const [dir, pins] = await Promise.all([directory(), db.mapPin.findMany({ where: { moderationStatus: "APPROVED", regionId: { not: null } }, orderBy: [{ isCanon: "desc" }, { name: "asc" }], select: { id: true, name: true, regionId: true, isCanon: true, x: true, y: true } })]);
  return dir.worlds.map((w) => ({
    key: w.key, name: w.name, width: w.width, height: w.height,
    places: w.places.filter((p) => p.kind === "PLACE" && !p.isHidden).map((p) => ({ id: p.id, name: p.name, color: p.color, geometry: p.geometry, opens: p.opensKey, pins: pins.filter((x) => x.regionId === p.id).map((x) => ({ id: x.id, name: x.name, at: [x.x, x.y] as [number, number] })) })),
  }));
}
export type WorldChoice = Awaited<ReturnType<typeof placeChoices>>[number];

/** One character, as the card that opens when somebody taps their face on a map. */
export async function personCard(characterId: string) {
  const [dir, c] = await Promise.all([
    directory(),
    db.character.findFirst({
      where: { id: characterId, ...ON_SHOW, droppedAt: null },
      select: {
        id: true, name: true, alias: true, portraitUrl: true, isNpc: true, userId: true, isSystemNpc: true, user: { select: { username: true } },
        memberships: { orderBy: byPlace, take: 1, where: { place: 0 }, select: { faction: { select: { slug: true, name: true, color: true } } } },
        whereabouts: { include: { pin: { select: { name: true } }, homePin: { select: { name: true } } } },
        phone: { select: { handle: true, closedAt: true, posts: { where: { visibility: "PUBLIC", moderationStatus: "APPROVED" }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, content: true, createdAt: true } } } },
      },
    }),
  ]);
  if (!c) return null;
  const scenes = await db.thread.findMany({ where: { locked: false, cast: { some: { characterId, leftAt: null } }, AND: [visibleThreads(null)] }, orderBy: { lastPostAt: "desc" }, take: 2, select: { id: true, title: true, lastPostAt: true, locationRegionId: true } });
  const w = c.whereabouts;
  const post = c.phone && !c.phone.closedAt ? c.phone.posts[0] : undefined;
  return {
    id: c.id, name: c.alias || c.name, realName: c.alias ? c.name : null, face: c.portraitUrl, npc: c.isNpc, userId: c.userId, player: c.isSystemNpc ? null : c.user.username, team: c.memberships[0]?.faction ?? null,
    where: (w ? { mode: w.mode as Mode, place: placeName(dir, w.regionId, w.pin?.name), to: placeName(dir, w.toRegionId), movedAt: w.movedAt.toISOString() } : { mode: "UNKNOWN", place: null, to: null, movedAt: new Date(0).toISOString() }) as Whereabouts,
    home: placeName(dir, w?.homeRegionId, w?.homePin?.name),
    presence: w ? { mode: w.mode, regionId: w.regionId, pinId: w.pinId, homeRegionId: w.homeRegionId, homePinId: w.homePinId, toRegionId: w.toRegionId, offersMove: w.offersMove } : null,
    scenes: scenes.map((t) => ({ id: t.id, title: t.title, when: t.lastPostAt.toISOString(), place: placeName(dir, t.locationRegionId) })),
    pulse: post && c.phone ? { id: post.id, handle: c.phone.handle, text: post.content.length > 140 ? `${post.content.slice(0, 138)}…` : post.content, when: post.createdAt.toISOString() } : null,
  };
}
export type PersonCard = NonNullable<Awaited<ReturnType<typeof personCard>>>;

/** Where somebody is, for their own page, with the piece of map around it. */
export async function whereaboutsOf(characterId: string) {
  const [dir, w] = await Promise.all([directory(), db.characterPresence.findUnique({ where: { characterId }, include: { pin: { select: { name: true, x: true, y: true } }, homePin: { select: { name: true } } } })]);
  const place = w && w.mode !== "UNKNOWN" ? dir.place.get(w.regionId ?? w.toRegionId ?? "") : undefined;
  const world = place && !place.isHidden ? dir.world.get(place.world) : undefined;
  return {
    where: w ? asWhere(dir, w) : NOWHERE,
    home: w && w.mode !== "HOME" ? placeName(dir, w.homeRegionId, w.homePin?.name) : null,
    presence: w ? { mode: w.mode as Mode, regionId: w.regionId, pinId: w.pinId, homeRegionId: w.homeRegionId, homePinId: w.homePinId, toRegionId: w.toRegionId, offersMove: w.offersMove } : null,
    map: world && place ? { world: { key: world.key, name: world.name, width: world.width, height: world.height }, geometry: place.geometry, color: place.color, at: w!.pin ? ([w!.pin.x, w!.pin.y] as [number, number]) : null, place: placeHref(place) } : null,
  };
}
export type Seen = Awaited<ReturnType<typeof whereaboutsOf>>;

/** The world at a glance, for the home page: a light for each place with somebody in it, and the busiest of them. */
export async function atAGlance() {
  const dir = await directory();
  const earth = dir.world.get("earth");
  if (!earth) return null;
  const rows = await db.characterPresence.groupBy({ by: ["regionId"], where: { mode: { in: ["HOME", "CURRENT"] }, regionId: { not: null }, character: { ...ON_SHOW, droppedAt: null } }, _count: true });
  const counts = new Map<string, number>();
  for (const r of rows) {
    const at = shownOn(dir, earth.key, r.regionId);
    if (at) counts.set(at, (counts.get(at) ?? 0) + r._count);
  }
  const lit = earth.places.filter((p) => !p.isHidden && counts.has(p.id)).map((p) => ({ id: p.id, name: p.name, color: p.color, at: middle(p.geometry), people: counts.get(p.id)!, href: p.opensKey && dir.world.has(p.opensKey) ? `/maps/${p.opensKey}` : placeHref(p) }));
  return { world: { key: earth.key, name: earth.name, width: earth.width, height: earth.height }, lights: lit.sort((a, b) => b.people - a.people || a.name.localeCompare(b.name)) };
}
export type Glance = NonNullable<Awaited<ReturnType<typeof atAGlance>>>;

/** How many of each team are in a place, the city behind it included. */
async function countTeams(ids: string[]) {
  const rows = await db.characterPresence.findMany({ where: { regionId: { in: ids }, mode: { in: ["HOME", "CURRENT"] }, character: { ...ON_SHOW, droppedAt: null } }, select: { character: { select: { memberships: { where: { place: 0 }, take: 1, select: { faction: { select: { slug: true, name: true, color: true } } } } } } } });
  const teams = new Map<string, { slug: string; name: string; color: string; count: number }>();
  for (const { character } of rows) {
    const f = character.memberships[0]?.faction ?? { slug: INDEPENDENT, name: "On their own", color: "#9aa4b2" };
    teams.set(f.slug, { ...f, count: (teams.get(f.slug)?.count ?? 0) + 1 });
  }
  return [...teams.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** A place with everything that has to do with it, for its own page and for the API. */
export async function placePage(key: string, slug: string, viewer: Viewer | null) {
  const dir = await directory();
  const world = dir.world.get(key);
  const place = world?.places.find((p) => p.slug === slug && p.kind === "PLACE");
  return world && place && (!place.isHidden || isMod(viewer)) ? placeDetail(place.id, viewer) : null;
}
export async function placeDetail(id: string, viewer: Viewer | null) {
  const dir = await directory();
  const place = dir.place.get(id);
  if (!place || (place.isHidden && !isMod(viewer))) return null;
  const world = dir.world.get(place.world)!;
  const ids = within(dir, id);
  const now = new Date();
  const [people, coming, happening, teams, pins, threads, going, events, comics, pulse, held] = await Promise.all([
    db.characterPresence.findMany({ where: { regionId: { in: ids }, mode: { in: ["HOME", "CURRENT"] }, character: { ...ON_SHOW, droppedAt: null } }, orderBy: { movedAt: "desc" }, take: 200, select: personSelect }),
    db.characterPresence.findMany({ where: { mode: "IN_TRANSIT", toRegionId: { in: ids }, NOT: { regionId: { in: ids } }, character: { ...ON_SHOW, droppedAt: null } }, orderBy: { movedAt: "desc" }, take: 30, select: personSelect }),
    happeningIn(ids, () => id, now),
    countTeams(ids),
    pinsOn(world.id, viewer).then((all) => all.filter((p) => p.placeId === id)),
    db.thread.findMany({ where: { AND: [visibleThreads(viewer), { locationRegionId: { in: ids } }, { NOT: goingOn(ids, now) }] }, orderBy: { lastPostAt: "desc" }, take: 12, select: { id: true, title: true, lastPostAt: true, locked: true, locationRegionId: true, author: { select: { username: true } } } }),
    db.thread.count({ where: goingOn(ids, now) }),
    db.timelineEvent.findMany({ where: { locationRegionId: { in: ids }, moderationStatus: "APPROVED", branchId: null, type: { not: "FLASHPOINT" } }, orderBy: [{ era: { order: "asc" } }, { sortOrder: "asc" }], take: 40, select: { id: true, title: true, dateLabel: true, type: true, locationRegionId: true, era: { select: { name: true, color: true, startYear: true, endYear: true } } } }),
    db.comicRun.findMany({ where: { AND: [onShelf(false), { locationRegionId: { in: ids } }] }, orderBy: { newestAt: { sort: "desc", nulls: "last" } }, take: 8, select: { id: true, title: true, subtitle: true, issueCount: true, owner: { select: { username: true } } } }),
    db.pulsePost.findMany({ where: { locationRegionId: { in: ids }, visibility: "PUBLIC", moderationStatus: "APPROVED", author: { closedAt: null } }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, content: true, createdAt: true, locationRegionId: true, author: { select: { handle: true, displayName: true, avatarUrl: true } } } }),
    db.mapRegion.findUniqueOrThrow({ where: { id }, select: { controllingFaction: true } }),
  ]);
  const inside = (at: string | null) => (at && at !== id ? dir.place.get(at)!.name : null);
  return {
    place: { ...placeView(dir, place), href: placeHref(place), control: held.controllingFaction },
    world: { key: world.key, name: world.name, width: world.width, height: world.height, parent: world.parentKey ? { key: world.parentKey, name: dir.world.get(world.parentKey)!.name } : null },
    people: people.map((r) => ({ ...asPerson(dir, world.key, r), inside: inside(r.regionId) })),
    coming: coming.map((r) => asPerson(dir, world.key, r)),
    happening: happening.map((h) => ({ ...h, inside: inside(h.placeId) })),
    teams, pins,
    threads: threads.map((t) => ({ id: t.id, title: t.title, when: t.lastPostAt.toISOString(), locked: t.locked, by: t.author.username, inside: inside(t.locationRegionId) })),
    scenes: going,
    history: events.map((e) => ({ id: e.id, title: e.title, date: e.dateLabel, fixed: e.type === "FIXED_POINT", era: e.era, inside: inside(e.locationRegionId) })),
    comics: comics.map((c) => ({ id: c.id, title: c.title, subtitle: c.subtitle, issues: c.issueCount, by: c.owner.username })),
    pulse: pulse.map((p) => ({ id: p.id, text: p.content.length > 200 ? `${p.content.slice(0, 198)}…` : p.content, when: p.createdAt.toISOString(), by: p.author, inside: inside(p.locationRegionId) })),
    /** The map behind it, as its picture. */
    opens: place.opensKey && dir.world.has(place.opensKey) ? (({ key, name, width, height }) => ({ key, name, width, height }))(dir.world.get(place.opensKey)!) : null,
    parts: place.opensKey ? (dir.world.get(place.opensKey)?.places ?? []).filter((p) => p.kind === "PLACE" && !p.isHidden).map((p) => ({ name: p.name, href: placeHref(p), color: p.color })) : [],
  };
}
export type PlacePage = NonNullable<Awaited<ReturnType<typeof placeDetail>>>;

/** What a team holds, and where its people are. For its page. */
export async function teamOnTheMap(slug: string) {
  const dir = await directory();
  const held = [...dir.place.values()].filter((p) => p.controllingFaction === slug && !p.isHidden && p.kind === "PLACE");
  return held.map((p) => ({ name: placeName(dir, p.id)!, href: placeHref(p), color: p.color, locked: p.controlLocked }));
}
export type { HappeningKind };
export { isIn };

/** Somebody by name, wherever they are, for the search on the maps. */
export async function findAnyone(q: string) {
  const words = q.trim();
  if (words.length < 2) return [];
  const dir = await directory();
  const rows = await db.character.findMany({
    where: { ...ON_SHOW, droppedAt: null, OR: [{ name: { contains: words, mode: "insensitive" } }, { alias: { contains: words, mode: "insensitive" } }] },
    orderBy: { name: "asc" }, take: 8,
    select: { id: true, name: true, alias: true, portraitUrl: true, memberships: { orderBy: byPlace, take: 1, where: { place: 0 }, select: { faction: { select: { slug: true } } } }, whereabouts: { include: { pin: { select: { name: true } } } } },
  });
  return rows.map((c) => ({ id: c.id, name: c.alias || c.name, face: c.portraitUrl, team: c.memberships[0]?.faction.slug ?? null, world: worldOf(dir, c.whereabouts), where: c.whereabouts ? asWhere(dir, c.whereabouts) : NOWHERE }));
}
export type Found = Awaited<ReturnType<typeof findAnyone>>[number];
const worldOf = (dir: Directory, w: { mode: string; regionId: string | null; toRegionId: string | null } | null) => (w && w.mode !== "UNKNOWN" ? (dir.place.get(w.regionId ?? w.toRegionId ?? "")?.world ?? null) : null);

/** The map to open for a link to somebody, and nothing if they are on none of them. */
export async function mapOfPerson(characterId: string) {
  return worldOf(await directory(), await db.characterPresence.findFirst({ where: { characterId, character: { ...ON_SHOW, droppedAt: null } }, select: { mode: true, regionId: true, toRegionId: true } }));
}
