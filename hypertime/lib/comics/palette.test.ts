import { describe, expect, it } from "vitest";
import { contrast } from "../accent";
import { fromTemplate, TEMPLATE_KEYS } from "./cover-design";
import { matchArt, paletteOf } from "./palette";

const fill = (...runs: [rgb: [number, number, number], count: number][]) => runs.flatMap(([c, n]) => Array.from({ length: n }, () => [...c, 255]).flat());

describe("colours from the picture", () => {
  it("finds the colours that matter, not five kinds of grey", () => {
    const got = paletteOf(fill([[120, 120, 120], 500], [[125, 122, 118], 300], [[200, 20, 30], 200], [[20, 40, 160], 150], [[250, 210, 40], 60]));
    expect(got[0]).toBe("#c8141e");
    expect(got).toContain("#1428a0");
    expect(got).toContain("#fad228");
    expect(got.length).toBeLessThanOrEqual(6);
  });
  it("leaves out what is see-through, and copes with nothing", () => {
    expect(paletteOf([255, 0, 0, 0])).toEqual([]);
    expect(paletteOf([])).toEqual([]);
  });
  it("always leaves a title that can be read", () => {
    const pictures = [["#101010"], ["#f5f5f5"], ["#c8141e", "#1428a0", "#fad228"], ["#334455", "#3a4a5a", "#445566"], ["#ffffff", "#000000"]];
    for (const p of pictures)
      for (const key of TEMPLATE_KEYS) {
        const { logo } = matchArt(fromTemplate(key, { title: "X" }), p);
        expect(contrast(logo.fill, logo.stroke)).toBeGreaterThanOrEqual(4);
      }
  });
  it("changes nothing without a picture", () => {
    const design = fromTemplate("NOIR", { title: "X" });
    expect(matchArt(design, [])).toBe(design);
  });
});
