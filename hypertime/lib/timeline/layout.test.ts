import { describe, expect, it } from "vitest";
import { layOut, within, type Item } from "./layout";
import type { StreamEra, StreamEvent } from "./stream";

const eras = [1, 2, 3].map((order): StreamEra => ({ id: `era${order}`, name: "", startYear: 0, endYear: 0, description: "", order, color: "#ffffff", protected: order === 3 }));
const event = (id: string, era: number, type: StreamEvent["type"] = "EVENT") => ({ id, eraId: `era${era}`, type }) as StreamEvent;
const many = Array.from({ length: 500 }, (_, i) => event(`e${i}`, i < 250 ? 1 : 2, i % 23 === 0 ? "FIXED_POINT" : i % 11 === 0 ? "RUN_EVENT" : "EVENT"));
const all = { showEmpty: true, showNow: true };

const overlap = (a: Item, b: Item, width: "wide" | "narrow") => {
  const apart = width === "wide" && a.side * b.side < 0; // on different sides of the line
  return !apart && a[width].top < b[width].top + b[width].height && b[width].top < a[width].top + a[width].height;
};

describe("laying out the Time Stream", () => {
  it("shows every era, says which are empty, and ends with the present", () => {
    expect(layOut(eras, [], "detail", all).items.map((i) => i.kind)).toEqual(["era", "empty", "era", "empty", "era", "empty", "now"]);
    expect(layOut(eras, [event("a", 2)], "detail", { showEmpty: false, showNow: true }).items.map((i) => i.kind)).toEqual(["era", "era", "event", "era", "now"]);
  });
  it.each(["detail", "overview"] as const)("keeps everything in order and lets nothing touch, in %s", (zoom) => {
    const { items, height } = layOut(eras, many, zoom, all);
    for (const width of ["wide", "narrow"] as const) {
      items.forEach((a, i) => {
        if (i > 0) expect(a[width].top + a.dot[width], `${a.key} comes after ${items[i - 1].key}`).toBeGreaterThan(items[i - 1][width].top + items[i - 1].dot[width]);
        for (const b of items.slice(i + 1, i + 6)) expect(overlap(a, b, width), `${a.key} and ${b.key} on ${width}`).toBe(false);
        expect(a[width].top + a[width].height).toBeLessThanOrEqual(height[width] + 0.001);
      });
    }
  });
  it("alternates sides, with Fixed Points across the line", () => {
    const { items } = layOut(eras, [event("a", 1), event("b", 1), event("x", 1, "FIXED_POINT"), event("c", 1)], "detail", all);
    expect(items.filter((i) => i.kind === "event").map((i) => i.side)).toEqual([-1, 1, 0, -1]);
  });
  it("draws only what is on the screen", () => {
    const { items, height } = layOut(eras, many, "detail", all);
    for (const width of ["wide", "narrow"] as const)
      for (let from = 0; from < height[width]; from += 97) {
        const [a, b] = within(items, width, from, from + 60);
        expect(b - a).toBeLessThan(20);
        const seen = items.filter((i) => i[width].top < from + 60 && i[width].top + i[width].height > from);
        for (const i of seen) expect(items.slice(a, b)).toContain(i);
      }
    expect(within(items, "wide", height.wide + 10, height.wide + 20)).toEqual([items.length, items.length]);
  });
});
