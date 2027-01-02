import type { z } from "zod";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { audit } from "../moderation";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import { directory, isIn, placeName, within, type Directory } from "./directory";
import type { Mode, Whereabouts } from "./rules";
import type { moveSchema, presenceSchema } from "./schemas";
import { stirAtlas } from "./stir";
import { recount } from "./territory";

/**
 * Where a character is. Their player says so, and nobody else: nothing on the forum moves somebody by itself. Everything
 * the maps show about people is counted from these rows.
 */
const gone = () => new ApiError(404, "That character does not exist.");

/** Somebody who can be anywhere at all, and whether this person may say where. */
async function mine(viewer: Viewer, characterId: string) {
  const c = await db.character.findUnique({ where: { id: characterId }, select: { id: true, name: true, alias: true, userId: true, approved: true, droppedAt: true, isSystemNpc: true, whereabouts: true } });
  if (!c) throw gone();
  const staff = isMod(viewer);
  const owner = c.userId === viewer.id && !c.isSystemNpc;
  if (!owner && !staff) throw new ApiError(403, c.isSystemNpc ? "Only the staff say where the forum’s own NPCs are." : "Only their player can say where they are.");
  if (!c.approved || c.droppedAt) throw new ApiError(409, `${c.alias || c.name} is not in play${c.droppedAt ? " any more" : " yet"}, so they cannot be anywhere.`);
  return { character: c, owner };
}

/** A place somebody can be in. An address says which place it belongs to by itself. */
export async function checkSpot(dir: Directory, regionId: string | null | undefined, pinId: string | null | undefined, tx: Tx | typeof db = db) {
  if (!regionId && !pinId) return { regionId: null, pinId: null };
  const pin = pinId ? await tx.mapPin.findFirst({ where: { id: pinId, moderationStatus: "APPROVED" }, select: { id: true, regionId: true } }) : null;
  if (pinId && !pin) throw new ApiError(422, "That address is not on the map any more.", { pinId: "Choose another address." });
  const place = dir.place.get(regionId ?? pin?.regionId ?? "");
  if (!place || place.kind !== "PLACE") throw new ApiError(422, "Choose a place from the list.", { regionId: "Choose a place from the list." });
  if (pin && pin.regionId !== place.id) throw new ApiError(422, "That address is somewhere else.", { pinId: "Choose an address in the same place." });
  return { regionId: place.id, pinId: pin?.id ?? null };
}

const asWhere = (dir: Directory, p: { mode: string; regionId: string | null; toRegionId: string | null; movedAt: Date; pin?: { name: string } | null }): Whereabouts => ({
  mode: p.mode as Mode, place: placeName(dir, p.regionId, p.pin?.name), address: Boolean(p.pin), to: placeName(dir, p.toRegionId), movedAt: p.movedAt.toISOString(),
});
export const NOWHERE: Whereabouts = { mode: "UNKNOWN", place: null, to: null, movedAt: new Date(0).toISOString() };
export { asWhere };

export async function setPresence(viewer: Viewer, characterId: string, input: z.output<typeof presenceSchema>) {
  const { character, owner } = await mine(viewer, characterId);
  if (!takeToken(`atlas:${viewer.id}`, 60, 10 * 60_000)) throw new ApiError(429, "Nobody travels that quickly. Try again in a few minutes.");
  const dir = await directory();
  const was = character.whereabouts;
  const home = input.homeRegionId === undefined && input.homePinId === undefined ? { regionId: was?.homeRegionId ?? null, pinId: was?.homePinId ?? null } : await checkSpot(dir, input.homeRegionId, input.homePinId);
  const here = input.regionId === undefined && input.pinId === undefined ? { regionId: was?.regionId ?? null, pinId: was?.pinId ?? null } : await checkSpot(dir, input.regionId, input.pinId);
  // A first home without anything else is where they are as well.
  const mode: Mode = input.mode ?? (input.regionId || input.pinId ? "CURRENT" : (was?.mode as Mode) && was?.mode !== "UNKNOWN" ? (was!.mode as Mode) : input.homeRegionId || input.homePinId ? "HOME" : "UNKNOWN");
  const homes = { homeRegionId: home.regionId, homePinId: home.pinId };
  const offersMove = input.offersMove ?? was?.offersMove ?? true;

  let next;
  if (mode === "UNKNOWN") next = { mode, regionId: null, pinId: null, toRegionId: null };
  else if (mode === "HOME") {
    if (!home.regionId) throw new ApiError(422, "Choose a home for them first.", { homeRegionId: "Choose a home first." });
    next = { mode, ...home, toRegionId: null };
  } else if (mode === "CURRENT") {
    // Whoever arrives without saying where has arrived where they were going.
    const there = input.regionId === undefined && input.pinId === undefined && was?.mode === "IN_TRANSIT" ? { regionId: was.toRegionId, pinId: null } : here;
    if (!there.regionId) throw new ApiError(422, "Choose where they are.", { regionId: "Choose a place." });
    next = { mode, ...there, toRegionId: null };
  } else {
    const to = await checkSpot(dir, input.toRegionId === undefined ? was?.toRegionId : input.toRegionId, null);
    if (!to.regionId) throw new ApiError(422, "Choose where they are going.", { toRegionId: "Choose a place." });
    if (to.regionId === here.regionId) throw new ApiError(422, "They are there already. Choose another place to go to.", { toRegionId: "Choose another place." });
    next = { mode, ...here, toRegionId: to.regionId };
  }
  // Changing only a home or the question is not a journey.
  const moved = !was || next.mode !== was.mode || next.regionId !== was.regionId || next.pinId !== was.pinId || next.toRegionId !== was.toRegionId || input.mode !== undefined || input.regionId !== undefined;
  const data = { ...homes, ...next, offersMove, ...(moved && { movedAt: new Date() }) };
  const saved = await db.characterPresence.upsert({ where: { characterId }, create: { characterId, ...data }, update: data, include: { pin: { select: { name: true } } } });
  if (!owner) await audit(viewer.id, { targetType: "CHARACTER", targetId: characterId, action: "ATLAS_MOVE", comment: placeName(dir, saved.toRegionId ?? saved.regionId) ?? "Off the grid" });
  if (moved) {
    stirAtlas("people");
    await recount();
  }
  return { characterId, mode, regionId: saved.regionId, pinId: saved.pinId, homeRegionId: saved.homeRegionId, homePinId: saved.homePinId, toRegionId: saved.toRegionId, offersMove, where: asWhere(dir, saved) };
}

export const moveTo = (viewer: Viewer, characterId: string, { regionId, pinId }: z.output<typeof moveSchema>) => setPresence(viewer, characterId, { mode: "CURRENT", regionId, pinId: pinId ?? null });
export const returnHome = (viewer: Viewer, characterId: string) => setPresence(viewer, characterId, { mode: "HOME" });

/** Writing in a scene where they are says that they are still there. */
export async function seenIn(characterId: string, threadPlace: string | null) {
  if (!threadPlace) return;
  const { count } = await db.characterPresence.updateMany({ where: { characterId, mode: "CURRENT", regionId: { in: within(await directory(), threadPlace) } }, data: { movedAt: new Date() } });
  if (count) stirAtlas("people");
}

export type MyPlace = { id: string; name: string; portraitUrl: string | null; npc: boolean; mode: Mode; regionId: string | null; pinId: string | null; homeRegionId: string | null; homePinId: string | null; toRegionId: string | null; offersMove: boolean; where: Whereabouts };
/** Everybody this person can move: their characters and NPCs. */
export async function myPeople(userId: string): Promise<MyPlace[]> {
  const [dir, rows] = await Promise.all([
    directory(),
    db.character.findMany({ where: { userId, isSystemNpc: false, approved: true, droppedAt: null }, orderBy: [{ isNpc: "asc" }, { createdAt: "asc" }], select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true, whereabouts: { include: { pin: { select: { name: true } } } } } }),
  ]);
  return rows.map(({ whereabouts: w, ...c }) => ({
    id: c.id, name: c.alias || c.name, portraitUrl: c.portraitUrl, npc: c.isNpc, mode: (w?.mode as Mode) ?? "UNKNOWN", regionId: w?.regionId ?? null, pinId: w?.pinId ?? null,
    homeRegionId: w?.homeRegionId ?? null, homePinId: w?.homePinId ?? null, toRegionId: w?.toRegionId ?? null, offersMove: w?.offersMove ?? true, where: w ? asWhere(dir, w) : NOWHERE,
  }));
}

/** Who of these is somewhere else than the scene they are about to write in, and wants to be asked about it. */
export async function elsewhere(characterIds: string[], threadPlace: string | null): Promise<Record<string, Whereabouts>> {
  if (!threadPlace || characterIds.length === 0) return {};
  const dir = await directory();
  const rows = new Map((await db.characterPresence.findMany({ where: { characterId: { in: characterIds } }, include: { pin: { select: { name: true } } } })).map((r) => [r.characterId, r]));
  return Object.fromEntries(characterIds.flatMap((id) => {
    const w = rows.get(id);
    const there = w && (w.mode === "HOME" || w.mode === "CURRENT") && isIn(dir, w.regionId, threadPlace);
    return there || w?.offersMove === false ? [] : [[id, w ? asWhere(dir, w) : NOWHERE]];
  }));
}
