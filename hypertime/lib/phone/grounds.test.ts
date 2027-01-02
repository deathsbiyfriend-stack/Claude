import { describe, expect, it } from "vitest";
import { contrast, READABLE } from "../accent";
import { GROUND_KEYS, groundOf, isGround, STORY_FONTS, storyFont } from "./grounds";

describe("what a story stands in front of", () => {
  it("can be read, whatever colour somebody chooses", () => {
    const steps = ["00", "3a", "7f", "b4", "ff"];
    const own = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
    for (const key of [...GROUND_KEYS, ...own]) {
      const g = groundOf(key)!;
      expect(Math.min(contrast(g.ink, g.from), contrast(g.ink, g.to)), key).toBeGreaterThanOrEqual(READABLE - 0.01);
    }
  });
  it("is one of ours or a plain colour, and nothing that could end up in a style sheet", () => {
    expect(["gotham", "#12ab9f"].every(isGround)).toBe(true);
    expect(["", "#FFF", "#12AB9F", "red", "toString", "url(x)", "#12ab9f;"].some(isGround)).toBe(false);
    expect([groundOf(null), groundOf("toString")]).toEqual([null, null]);
  });
  it("has letterings that exist", () => {
    for (const key of STORY_FONTS) expect(storyFont(key).css).toBeTruthy();
    expect(storyFont("nothing")).toBe(storyFont("clean"));
  });
});
