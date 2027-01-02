import { Prisma } from "../../generated/prisma/client";
import { db } from "../db";
import { doorOf, directory, forgetDirectory } from "./directory";
import { DAY, INDEPENDENT, whoHolds } from "./rules";
import { stirAtlas } from "./stir";

/** Characters that count: approved, still in play, and not the cast of somebody who is banned for good. See ON_SHOW in lib/npcs/filters.ts. */
const COUNTS = Prisma.sql`c.approved AND c."droppedAt" IS NULL AND NOT (c."isNpc" AND NOT c."isSystemNpc" AND EXISTS (SELECT 1 FROM bans b WHERE b."userId" = c."userId" AND b."liftedAt" IS NULL AND b.until IS NULL))`;

/**
 * Counts who is where and decides who holds what, on every map at once: it is one question to the database. Whoever is in
 * The Narrows counts for Gotham City as well. A place a moderator has settled stays as it is. Returns how many changed hands.
 */
export async function recount() {
  const dir = await directory();
  const changed = await db.$transaction(async (tx) => {
    // Two at once would each write down what they saw first.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7201)`;
    const rows = await tx.$queryRaw<{ regionId: string; team: string; n: number }[]>`
      SELECT p."regionId", coalesce(f.slug, ${INDEPENDENT}) AS team, count(*)::int AS n
      FROM character_presences p
      JOIN characters c ON c.id = p."characterId" AND ${COUNTS}
      LEFT JOIN faction_members m ON m."characterId" = c.id AND m.place = 0
      LEFT JOIN factions f ON f.id = m."factionId"
      WHERE p."regionId" IS NOT NULL AND p.mode IN ('HOME', 'CURRENT')
      GROUP BY 1, 2`;
    const counts = new Map<string, Map<string, number>>();
    for (const { regionId, team, n } of rows) {
      const place = dir.place.get(regionId);
      for (const id of [regionId, place && doorOf(dir, place.world)?.id]) {
        if (!id) continue;
        const here = counts.get(id) ?? counts.set(id, new Map()).get(id)!;
        here.set(team, (here.get(team) ?? 0) + n);
      }
    }
    const held = await tx.mapRegion.findMany({ where: { controlLocked: false, kind: "PLACE" }, select: { id: true, controllingFaction: true } });
    const moves = held.flatMap((r) => {
      const next = whoHolds(counts.get(r.id) ?? new Map());
      return next === r.controllingFaction ? [] : [{ id: r.id, next }];
    });
    for (const { id, next } of moves) await tx.mapRegion.update({ where: { id }, data: { controllingFaction: next } });
    return moves.length;
  });
  if (changed) {
    forgetDirectory();
    stirAtlas("people");
  }
  return changed;
}

const soon = globalThis as unknown as { atlasCount?: NodeJS.Timeout };
/** Counts again in a moment, for a change that touches the maps without being about them: somebody leaves the story, or a team. */
export function recountSoon() {
  soon.atlasCount ??= setTimeout(() => {
    soon.atlasCount = undefined;
    stirAtlas("people");
    recount().catch((e) => console.error("The Atlas could not be counted:", e));
  }, 1500).unref();
}
export async function sweepAtlas(now = new Date()) {
  await recount();
  await db.mapIncident.deleteMany({ where: { expiresAt: { lt: new Date(now.getTime() - 30 * DAY) } } });
  await db.mapPin.deleteMany({ where: { moderationStatus: "DENIED", updatedAt: { lt: new Date(now.getTime() - 30 * DAY) } } });
}
