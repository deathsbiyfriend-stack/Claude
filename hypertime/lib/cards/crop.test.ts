import { describe, expect, it } from "vitest";
import { mostZoom, place } from "./crop";
import { keysOf } from "./catalog";
import { heightOf, SHAPES, type Shape } from "./frames";

/** Where a point of the picture ends up in the box, in percent. */
const lands = (p: ReturnType<typeof place>, x: number, y: number) => [p.left + p.width * x, p.top + p.height * y];
const ratios = keysOf("frame").flatMap((frame) => (Object.keys(SHAPES) as Shape[]).map((shape) => 100 / heightOf(frame, shape)));

describe("laying a picture over a frame", () => {
  it("leaves no gap, whatever the picture, the frame and the point", () => {
    for (const size of [{ width: 200, height: 200 }, { width: 4000, height: 500 }, { width: 400, height: 3000 }])
      for (const ratio of ratios)
        for (const [x, y, zoom] of [[0, 0, 1], [1, 1, 1], [0.5, 0.2, 1], [0.9, 0.1, 3]]) {
          const p = place(size, ratio, { x, y, zoom });
          expect(p.left).toBeLessThanOrEqual(1e-6);
          expect(p.top).toBeLessThanOrEqual(1e-6);
          expect(p.left + p.width).toBeGreaterThanOrEqual(100 - 1e-6);
          expect(p.top + p.height).toBeGreaterThanOrEqual(100 - 1e-6);
          expect(p.width / p.height * ratio).toBeCloseTo(size.width / size.height, 6);
        }
  });
  it("keeps the chosen point in view in every frame", () => {
    for (const ratio of ratios) {
      const [x, y] = lands(place({ width: 1000, height: 2000 }, ratio, { x: 0.5, y: 0.2, zoom: 1 }), 0.5, 0.2);
      expect(x).toBeCloseTo(50);
      expect(y).toBeGreaterThan(5);
      expect(y).toBeLessThanOrEqual(50 + 1e-6);
    }
  });
  it("says how wide it can be drawn before it has to be stretched", () => {
    expect(place({ width: 200, height: 200 }, 1, { x: 0.5, y: 0.5, zoom: 1 }).sharp).toBeCloseTo(200);
    expect(place({ width: 200, height: 200 }, 1, { x: 0.5, y: 0.5, zoom: 2 }).sharp).toBeCloseTo(100);
  });
  it("does not let anybody zoom in until it is a blur", () => {
    expect(mostZoom({ width: 128, height: 128 }, 1)).toBeCloseTo(1.3);
    expect(mostZoom({ width: 90, height: 128 }, 1)).toBe(1);
    expect(mostZoom({ width: 3000, height: 3000 }, 1)).toBe(4);
  });
});
