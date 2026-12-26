import { describe, expect, it } from "vitest";
import { DEFAULT_STYLE, readStyle, styleSchema } from "./profile-style";

describe("readStyle", () => {
  it("gives everyone the standard look until they choose", () => {
    expect(readStyle({})).toEqual(DEFAULT_STYLE);
    expect(readStyle(null)).toEqual(DEFAULT_STYLE);
  });
  it("keeps the good parts when one part is no longer known", () => {
    expect(readStyle({ accent: "#b3122a", frame: "trapezoid", name: "glow" })).toEqual({ ...DEFAULT_STYLE, accent: "#b3122a", name: "glow" });
  });
});

describe("styleSchema", () => {
  const good = { ...DEFAULT_STYLE, scene: null };
  it("takes only real colours, because the value goes into a style attribute", () => {
    expect(styleSchema.safeParse(good).success).toBe(true);
    expect(styleSchema.safeParse({ ...good, accent: "red;background:url(//x)" }).success).toBe(false);
  });
  it("holds the line to its length", () => {
    expect(styleSchema.safeParse({ ...good, tagline: "x".repeat(81) }).success).toBe(false);
  });
});
