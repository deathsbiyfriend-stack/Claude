import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import { isMod, type Viewer } from "../roles";
import { directory, forgetDirectory, type Place } from "./directory";
import { DAY, DISPUTED, INDEPENDENT } from "./rules";
import type { incidentSchema, placePatchSchema, placeSchema } from "./schemas";
import { shapeTypeOf } from "./shapes";
import { stirAtlas } from "./stir";
import { recount } from "./territory";

/** What moderators do to the maps: places, who holds them, and notices. */
const staffOnly = (viewer: Viewer) => {
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can change the maps.");
};
export const slugOf = (name: string) => name.normalize("NFKD").replace(/[\u0300-\u036f’']/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "place";
const gone = () => new ApiError(404, "That place is not on the map any more.");

async function freeSlug(worldId: string, name: string) {
  const base = slugOf(name);
  const taken = new Set((await db.mapRegion.findMany({ where: { worldId, slug: { startsWith: base } }, select: { slug: true } })).map((r) => r.slug));
  for (let n = 1; ; n++) if (!taken.has(n === 1 ? base : `${base}-${n}`)) return n === 1 ? base : `${base}-${n}`;
}
const settled = () => {
  forgetDirectory();
  stirAtlas("places");
};

export async function addPlace(viewer: Viewer, key: string, input: z.output<typeof placeSchema>) {
  staffOnly(viewer);
  const world = (await directory()).world.get(key);
  if (!world) throw new ApiError(404, "There is no such map.");
  const place = await db.mapRegion.create({ data: { ...input, geometry: input.geometry as Prisma.InputJsonValue, shapeType: shapeTypeOf(input.geometry), worldId: world.id, slug: await freeSlug(world.id, input.name), order: world.places.length } });
  await audit(viewer.id, { targetType: "MAP_REGION", targetId: place.id, action: "MAP_REGION_CREATE" });
  settled();
  return { id: place.id, slug: place.slug };
}

export async function editPlace(viewer: Viewer, id: string, { geometry, ...patch }: z.output<typeof placePatchSchema>) {
  staffOnly(viewer);
  const place = (await directory()).place.get(id);
  if (!place) throw gone();
  if (patch.controllingFaction && patch.controllingFaction !== INDEPENDENT && patch.controllingFaction !== DISPUTED && !(await db.faction.count({ where: { slug: patch.controllingFaction } }))) throw new ApiError(422, "Choose a team from the list.", { controllingFaction: "Choose a team from the list." });
  if (patch.kind === "ZONE" && place.opensKey) throw new ApiError(422, "There is a whole world behind this place, so it stays one.");
  // Saying who holds it means that it is settled. Otherwise it would be counted again a moment later.
  const controlLocked = patch.controlLocked ?? (patch.controllingFaction !== undefined ? true : undefined);
  await db.mapRegion.update({ where: { id }, data: { ...patch, controlLocked, ...(geometry && { geometry: geometry as Prisma.InputJsonValue, shapeType: shapeTypeOf(geometry) }) } });
  const what = [patch.isHidden === true && "Hidden", patch.isHidden === false && place.isHidden && "On the map again", patch.controlLocked === false && place.controlLocked && "Unlocked", controlLocked && `Locked: ${patch.controllingFaction === undefined ? (place.controllingFaction ?? "nobody") : (patch.controllingFaction ?? "nobody")}`, geometry && "Moved"].filter(Boolean).join(". ");
  await audit(viewer.id, { targetType: "MAP_REGION", targetId: id, action: "MAP_REGION_EDIT", comment: what || null });
  settled();
  if (controlLocked === false) await recount();
  return { id };
}

/** Takes a place away for good. Whoever is in it is off the grid then, and threads that are set in it lose their place. */
export async function deletePlace(viewer: Viewer, id: string) {
  staffOnly(viewer);
  const place = (await directory()).place.get(id);
  if (!place) throw gone();
  if (place.opensKey) throw new ApiError(409, `There is a whole world behind ${place.name}. Hide it instead.`);
  if (place.isCanon && viewer.role !== "ADMIN") throw new ApiError(403, "Only an admin can delete a place that came with the maps. You can hide it.");
  await db.$transaction(async (tx) => {
    await tx.characterPresence.updateMany({ where: { toRegionId: id, mode: "IN_TRANSIT" }, data: { mode: "CURRENT", toRegionId: null } });
    await tx.mapRegion.delete({ where: { id } });
    await tx.characterPresence.updateMany({ where: { mode: { in: ["CURRENT", "HOME"] }, regionId: null }, data: { mode: "UNKNOWN", pinId: null } });
  });
  await audit(viewer.id, { targetType: "MAP_REGION", targetId: id, action: "MAP_REGION_DELETE", comment: place.name });
  settled();
  stirAtlas("people");
  stirAtlas("happening");
  await recount();
  return { id };
}

export async function addIncident(viewer: Viewer, { days, color, threadId, ...input }: z.output<typeof incidentSchema>) {
  staffOnly(viewer);
  const dir = await directory();
  const place = dir.place.get(input.regionId);
  if (!place || place.kind !== "PLACE") throw new ApiError(422, "Choose a place from the list.", { regionId: "Choose a place from the list." });
  if (threadId && !(await db.thread.count({ where: { id: threadId } }))) throw new ApiError(422, "That thread does not exist.", { threadId: "That thread does not exist." });
  const made = await db.mapIncident.create({ data: { ...input, color: color ?? null, threadId: threadId ?? null, worldId: dir.world.get(place.world)!.id, createdById: viewer.id, expiresAt: days ? new Date(Date.now() + days * DAY) : null } });
  await audit(viewer.id, { targetType: "MAP_INCIDENT", targetId: made.id, action: "MAP_INCIDENT_CREATE", comment: made.title });
  stirAtlas("happening");
  return { id: made.id };
}
export async function endIncident(viewer: Viewer, id: string) {
  staffOnly(viewer);
  const made = await db.mapIncident.findUnique({ where: { id }, select: { title: true } });
  if (!made) throw new ApiError(404, "That notice is down already.");
  await db.mapIncident.deleteMany({ where: { id } });
  await audit(viewer.id, { targetType: "MAP_INCIDENT", targetId: id, action: "MAP_INCIDENT_DELETE", comment: made.title });
  stirAtlas("happening");
  return { id };
}

/** Somewhere a thread, an event, a comic or a post can be set. */
export async function checkPlace(id: string | null | undefined): Promise<string | null | undefined> {
  if (!id) return id;
  const place: Place | undefined = (await directory()).place.get(id);
  if (!place || place.kind !== "PLACE") throw new ApiError(422, "Choose a place from the list.", { locationRegionId: "Choose a place from the list." });
  return id;
}
