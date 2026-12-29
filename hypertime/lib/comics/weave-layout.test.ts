import { describe, expect, it } from "vitest";
import { around, GAP, hang, strand } from "./weave-layout";

const ids = Array.from({ length: 40 }, (_, i) => `run-${i}`);
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("the Weave", () => {
  it("hangs the same comics in the same places", () => expect(hang(ids, [{ a: "run-1", b: "run-2", weight: 3 }])).toEqual(hang(ids, [{ a: "run-1", b: "run-2", weight: 3 }])));
  it("keeps covers off each other", () => {
    const ties = ids.slice(1).map((b, i) => ({ a: ids[Math.floor(i / 3)], b, weight: 1 + (i % 9) }));
    const spots = [...hang(ids, ties).values()];
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(far(spots[i], spots[j])).toBeGreaterThan(GAP * 0.55);
  });
  it("brings what belongs together closer than what does not", () => {
    const spots = hang(["a", "b", "c", "d"], [{ a: "a", b: "b", weight: 8 }, { a: "c", b: "d", weight: 8 }]);
    const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => spots.get(id)!);
    expect(far(a, b)).toBeLessThan(Math.min(far(a, c), far(a, d), far(b, c), far(b, d)));
  });
  it("copes with nothing, with one, and with a tie to something that is not there", () => {
    expect(hang([], []).size).toBe(0);
    expect(around([]).w).toBeGreaterThan(0);
    expect(hang(["a"], [{ a: "a", b: "gone", weight: 1 }]).get("a")).toEqual({ x: 0, y: 0 });
  });
  it("lets a second thread hang lower than the first", () => {
    const [a, b] = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    const low = (d: string) => Number(d.match(/Q\S+ (\S+)/)![1]);
    expect(low(strand(a, b, 1))).toBeGreaterThan(low(strand(a, b, 0)));
  });
});
