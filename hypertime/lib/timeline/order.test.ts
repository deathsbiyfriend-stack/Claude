import { describe, expect, it } from "vitest";
import { GAP, inOrder, placeAmong, ROOM, spreadOut, type Direction, type Placed } from "./order";

const era = (...at: number[]): Placed[] => at.map((sortOrder, i) => ({ id: String.fromCharCode(97 + i), sortOrder }));

/** What lib/timeline/placement.ts does with the rows: makes room first when there is none. */
function add(events: Placed[], id: string, reference: string, direction: Direction) {
  let spot = placeAmong(events, reference, direction);
  if (spot === null) {
    events = spreadOut(events);
    spot = placeAmong(events, reference, direction);
  }
  return [...events, { id, sortOrder: spot! }].sort(inOrder);
}
const ids = (events: Placed[]) => events.map((e) => e.id).join("");

describe("placing an event", () => {
  it("starts an empty era at 1", () => expect(placeAmong([], "end", "after")).toBe(1));
  it("adds to the end", () => expect(placeAmong(era(1, 2, 7.5), "end", "after")).toBe(8.5));
  it("goes after the last one", () => expect(placeAmong(era(1, 2), "b", "after")).toBe(3));
  it("goes before the first one", () => expect(placeAmong(era(1, 2), "a", "before")).toBe(0));
  it("goes half way between two with room", () => {
    expect(placeAmong(era(100, 200), "a", "after")).toBe(150);
    expect(placeAmong(era(100, 200), "b", "before")).toBe(150);
    expect(placeAmong(era(1, 3), "a", "after")).toBe(2);
  });
  it("says when there is no room", () => {
    expect(placeAmong(era(1, 2), "a", "after")).toBeNull();
    expect(placeAmong(era(1, 2.9), "b", "before")).toBeNull();
  });
  it("treats two in the same place as no room", () => expect(placeAmong(era(4, 4), "a", "after")).toBeNull());
  it("knows when the reference is somewhere else", () => expect(placeAmong(era(1), "z", "after")).toBeUndefined());

  it("spreads a crowded era out to whole numbers in the same order", () => {
    const wide = spreadOut(era(1, 1, 1.5, 2));
    expect(wide.map((e) => e.sortOrder)).toEqual([ROOM, 2 * ROOM, 3 * ROOM, 4 * ROOM]);
    expect(ids(wide)).toBe("abcd");
  });
  it("puts it in the right place after making room", () => {
    expect(ids(add(era(1, 2, 3), "x", "a", "after"))).toBe("axbc");
    expect(ids(add(era(1, 2, 3), "x", "c", "before"))).toBe("abxc");
    expect(ids(add(era(5, 5, 5), "x", "b", "after"))).toBe("abxc");
  });

  it("keeps its promises however often somebody adds between the same two", () => {
    let events = era(1, 2);
    for (let i = 0; i < 400; i++) {
      const before = ids(events);
      const reference = events[(i * 7) % events.length].id;
      const direction = i % 3 ? "after" : "before";
      events = add(events, `<${i}>`, reference, direction);
      const at = events.findIndex((e) => e.id === `<${i}>`);
      expect(events[direction === "after" ? at - 1 : at + 1].id).toBe(reference);
      expect(ids(events.filter((e) => e.id !== `<${i}>`))).toBe(before);
      for (let n = 1; n < events.length; n++) expect(events[n].sortOrder - events[n - 1].sortOrder).toBeGreaterThanOrEqual(GAP);
    }
  });
});
