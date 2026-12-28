import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { placeAmong, ROOM, spreadOut, type Direction } from "./order";

/**
 * Where a new event goes: after or before another one, or at the end of the era. Two people adding at once take
 * turns, as long as this runs in the transaction that saves the event. `moving` is an event that is already here and on its way elsewhere.
 */
export async function computeSortOrder(eraId: string, branchId: string | null, referenceEventId: string, direction: Direction, tx: Tx | typeof db = db, moving?: string): Promise<number> {
  await tx.$queryRaw`SELECT 1 FROM timeline_eras WHERE id = ${eraId}::uuid FOR UPDATE`;
  const events = await tx.timelineEvent.findMany({ where: { eraId, branchId, id: moving ? { not: moving } : undefined }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, sortOrder: true } });
  const spot = placeAmong(events, referenceEventId, direction);
  if (spot === undefined) throw new ApiError(422, "The event you placed this beside is not in that era any more. Choose the place again.", { reference: "Choose the place again." });
  if (spot !== null) return spot;
  // Written straight to the table, so that nobody's event counts as changed because a neighbour moved in.
  await tx.$executeRaw`
    UPDATE timeline_events e SET "sortOrder" = n.place * ${ROOM}::int
    FROM (SELECT id, row_number() OVER (ORDER BY "sortOrder", id) AS place FROM timeline_events
          WHERE "eraId" = ${eraId}::uuid AND "branchId" IS NOT DISTINCT FROM ${branchId}::uuid AND id IS DISTINCT FROM ${moving ?? null}::uuid) n
    WHERE e.id = n.id`;
  return placeAmong(spreadOut(events), referenceEventId, direction)!;
}
