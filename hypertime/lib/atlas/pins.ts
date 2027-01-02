import type { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { audit } from "../moderation";
import { notify, queueChanged } from "../notify";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import { directory, placeHref, placeName, type Directory } from "./directory";
import { PIN_ICONS } from "./icons";
import { ATLAS } from "./rules";
import type { pinPatchSchema, pinSchema } from "./schemas";
import { areaOf, corners, holds, type Spot } from "./shapes";
import { stirAtlas } from "./stir";

/** Addresses on the maps. Everybody can add their own, and a moderator looks at it first until somebody is known here. */
export type PinView = { id: string; name: string; about: string; at: Spot; icon: string; color: string | null; canon: boolean; placeId: string | null; owner: { id: string; username: string } | null; status: "PENDING" | "APPROVED" | "DENIED"; comment: string | null };
const select = { id: true, name: true, about: true, x: true, y: true, icon: true, color: true, isCanon: true, regionId: true, moderationStatus: true, modComment: true, owner: { select: { id: true, username: true } } } satisfies Prisma.MapPinSelect;
const show = ({ x, y, isCanon, regionId, moderationStatus, modComment, ...p }: Prisma.MapPinGetPayload<{ select: typeof select }>): PinView => ({ ...p, at: [x, y], canon: isCanon, placeId: regionId, status: moderationStatus, comment: modComment });

/** What a visitor sees on a map: everything that is up, and what they have waiting themselves. */
export const pinsOn = async (worldId: string, viewer: Pick<Viewer, "id"> | null) =>
  (await db.mapPin.findMany({ where: { worldId, OR: [{ moderationStatus: "APPROVED" }, ...(viewer ? [{ ownerId: viewer.id }] : [])] }, orderBy: [{ isCanon: "desc" }, { createdAt: "asc" }], take: 1000, select })).map(show);

/** Somebody who has shown that they know how things go here. An address that is turned down starts the count again. */
export async function trustedWithPins(tx: Tx | typeof db, viewer: Pick<Viewer, "id" | "role">) {
  if (isMod(viewer)) return true;
  const { pinDeniedAt } = await tx.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { pinDeniedAt: true } });
  return (await tx.post.count({ where: { authorId: viewer.id, moderationStatus: "APPROVED", createdAt: pinDeniedAt ? { gt: pinDeniedAt } : undefined } })) >= ATLAS.trustedPosts;
}

/** The smallest place around a spot. An address in the sea is not in one. */
function placeAt(dir: Directory, key: string, spot: Spot) {
  const around = dir.world.get(key)!.places.filter((p) => p.kind === "PLACE" && holds(p.geometry, spot));
  return around.sort((a, b) => areaOf(corners(a.geometry)) - areaOf(corners(b.geometry)))[0]?.id ?? null;
}
function checkSpot(dir: Directory, key: string, x: number, y: number) {
  const world = dir.world.get(key)!;
  if (x < 0 || y < 0 || x > world.width || y > world.height) throw new ApiError(422, "That is off the map. Choose a spot on it.", { x: "Choose a spot on the map." });
  return placeAt(dir, key, [x, y]);
}
const worldOf = (dir: Directory, key: string) => {
  const world = dir.world.get(key);
  if (!world) throw new ApiError(404, "There is no such map.");
  return world;
};

export async function addPin(viewer: Viewer, key: string, input: z.output<typeof pinSchema>) {
  const dir = await directory();
  const world = worldOf(dir, key);
  const staff = isMod(viewer);
  if (!staff && !(input.icon in PIN_ICONS)) throw new ApiError(422, "Choose a picture from the list.", { icon: "Choose a picture from the list." });
  const regionId = checkSpot(dir, key, input.x, input.y);
  if (!takeToken(`pins:${viewer.id}`, staff ? 60 : 10, 60 * 60_000)) throw new ApiError(429, "That is a lot of addresses for one hour. Try again later.");
  const pin = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT 1 FROM users WHERE id = ${viewer.id}::uuid FOR UPDATE`;
    if (!staff) {
      const mine = await tx.mapPin.groupBy({ by: ["moderationStatus"], where: { ownerId: viewer.id }, _count: true });
      const count = (status: string) => mine.find((m) => m.moderationStatus === status)?._count ?? 0;
      if (count("PENDING") >= ATLAS.openPins) throw new ApiError(409, `${ATLAS.openPins} of your addresses are waiting for a moderator already. Wait for an answer first.`);
      if (count("APPROVED") + count("PENDING") >= ATLAS.mostPins) throw new ApiError(409, `You have ${ATLAS.mostPins} addresses on the maps. Take one away first.`);
    }
    const trusted = await trustedWithPins(tx, viewer);
    return tx.mapPin.create({ data: { ...input, worldId: world.id, regionId, ownerId: viewer.id, moderationStatus: trusted ? "APPROVED" : "PENDING" }, select });
  });
  if (pin.moderationStatus === "PENDING") queueChanged();
  else stirAtlas("places");
  return show(pin);
}

async function ours(viewer: Viewer, id: string) {
  const pin = await db.mapPin.findUnique({ where: { id }, include: { world: { select: { key: true } } } });
  if (!pin) throw new ApiError(404, "That address is not on the map any more.");
  if (pin.ownerId !== viewer.id && !isMod(viewer)) throw new ApiError(403, pin.isCanon ? "Only the staff can change the places everybody knows." : "Only whoever added this address can change it.");
  return pin;
}

/** New words, or a new spot, are read again, unless whoever wrote them is known here. A new colour is not. */
export async function editPin(viewer: Viewer, id: string, patch: z.output<typeof pinPatchSchema>) {
  const pin = await ours(viewer, id);
  const staff = isMod(viewer);
  if (patch.icon && !staff && !(patch.icon in PIN_ICONS)) throw new ApiError(422, "Choose a picture from the list.", { icon: "Choose a picture from the list." });
  const dir = await directory();
  const moved = patch.x !== undefined || patch.y !== undefined;
  const regionId = moved ? checkSpot(dir, pin.world.key, patch.x ?? pin.x, patch.y ?? pin.y) : undefined;
  const reworded = (patch.name !== undefined && patch.name !== pin.name) || (patch.about !== undefined && patch.about !== pin.about);
  // A moderator who puts something right leaves it where it stands. Everybody else’s words wait, unless they are known here.
  const status = !staff && (reworded || pin.moderationStatus !== "APPROVED") ? ((await trustedWithPins(db, viewer)) ? ("APPROVED" as const) : ("PENDING" as const)) : undefined;
  const saved = await db.mapPin.update({ where: { id }, data: { ...patch, regionId, moderationStatus: status, modComment: status ? null : undefined }, select });
  // Whoever was at that address is still in the place it was in before.
  if (moved && regionId !== pin.regionId) await db.$transaction([db.characterPresence.updateMany({ where: { pinId: id }, data: { pinId: null } }), db.characterPresence.updateMany({ where: { homePinId: id }, data: { homePinId: null } }), db.thread.updateMany({ where: { locationPinId: id }, data: { locationPinId: null } })]);
  if (pin.ownerId !== viewer.id) await audit(viewer.id, { targetType: "MAP_PIN", targetId: id, action: "MAP_PIN_EDIT" });
  if (status === "PENDING" || pin.moderationStatus === "PENDING") queueChanged();
  stirAtlas("places");
  return show(saved);
}

export async function deletePin(viewer: Viewer, id: string) {
  const pin = await ours(viewer, id);
  await db.mapPin.delete({ where: { id } });
  if (pin.ownerId !== viewer.id) {
    await audit(viewer.id, { targetType: "MAP_PIN", targetId: id, action: "MAP_PIN_DELETE", comment: pin.name });
    if (pin.ownerId) await notify(pin.ownerId, { type: "MODERATION", title: `Taken off the map: ${pin.name}`, body: "A moderator removed this address. Ask them if you want to know why." });
  }
  if (pin.moderationStatus === "PENDING") queueChanged();
  stirAtlas("places");
  return { id };
}

// ---- For the moderators

const WAITING = { moderationStatus: "PENDING" } satisfies Prisma.MapPinWhereInput;
export const pinsWaiting = () => db.mapPin.count({ where: WAITING });
export async function pinQueue(take: number) {
  const [dir, rows] = await Promise.all([
    directory(),
    db.mapPin.findMany({ where: WAITING, orderBy: [{ owner: { boosterTier: "desc" } }, { createdAt: "asc" }], take, select: { ...select, createdAt: true, updatedAt: true, world: { select: { key: true, name: true, width: true, height: true } }, owner: { select: { id: true, username: true, boosterTier: true } } } }),
  ]);
  return rows.map((p) => ({ ...show(p), createdAt: p.createdAt, updatedAt: p.updatedAt, boosterTier: p.owner?.boosterTier ?? 0, world: p.world, place: placeName(dir, p.regionId) }));
}
export type WaitingPin = Awaited<ReturnType<typeof pinQueue>>[number];

/** The verdict on an address. */
export async function judgePin(id: string, status: "APPROVED" | "DENIED", comment: string | null, seen?: Date) {
  const pin = await db.mapPin.findUnique({ where: { id }, select: { ownerId: true, name: true, regionId: true, world: { select: { key: true } } } });
  if (!pin) throw new ApiError(404, "That address is not there any more.");
  const { count } = await db.mapPin.updateMany({ where: { id, moderationStatus: "PENDING", updatedAt: seen }, data: { moderationStatus: status, modComment: comment } });
  if (count === 0) throw new ApiError(409, "This one was already handled, or its owner changed it while you were reading. Reload to see where it stands.");
  if (status === "DENIED" && pin.ownerId) await db.user.update({ where: { id: pin.ownerId }, data: { pinDeniedAt: new Date() } });
  stirAtlas("places");
  return { owner: pin.ownerId, title: `the address “${pin.name}”`, href: `/maps/${pin.world.key}?pin=${id}` };
}
export const pinHref = (dir: Directory, pin: { id: string; regionId: string | null; world: string }) => {
  const place = pin.regionId ? dir.place.get(pin.regionId) : null;
  return place ? placeHref(place) : `/maps/${pin.world}?pin=${pin.id}`;
};
