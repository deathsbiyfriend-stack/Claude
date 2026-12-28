/** Working out where an event sits inside its era. Pure, so it can be tested without a database: lib/timeline/placement.ts reads and writes the rows. */

/** The least room an event keeps to its neighbours. */
export const GAP = 1;
/** What a crowded era is spread out to, so that the next hundred or so fit without doing it again. */
export const ROOM = 100;

export type Direction = "after" | "before";
export type Placed = { id: string; sortOrder: number };

export const inOrder = (a: Placed, b: Placed) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The number for a new event, null when there is no room beside the reference, or undefined when the reference is not here. `events` are the era's, in order. */
export function placeAmong(events: Placed[], reference: string, direction: Direction): number | null | undefined {
  if (reference === "end") return events.length > 0 ? events[events.length - 1].sortOrder + GAP : GAP;
  const at = events.findIndex((e) => e.id === reference);
  if (at < 0) return undefined;
  const here = events[at].sortOrder;
  const beside = events[direction === "after" ? at + 1 : at - 1];
  if (!beside) return direction === "after" ? here + GAP : here - GAP;
  const middle = (here + beside.sortOrder) / 2;
  return Math.abs(beside.sortOrder - here) >= GAP * 2 ? middle : null;
}

/** The same events in the same order, on whole numbers with room between them. */
export const spreadOut = (events: Placed[]): Placed[] => events.map((e, i) => ({ id: e.id, sortOrder: (i + 1) * ROOM }));
