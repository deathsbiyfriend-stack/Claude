import { describe, expect, it } from "vitest";
import { accentTheme, contrast } from "./accent";
import { PALETTE } from "./ink";

const body = { dark: "#eef2ff", light: "#0b1437" };

describe("accentTheme", () => {
  const picks = [...PALETTE.map((c) => c.hex), "#000000", "#ffffff", "#0000ff", "#ffff00", "#00ff00", "#ff0000", "#7f7f7f", "#200010"];
  it.each(picks)("keeps everything readable with %s", (pick) => {
    const t = accentTheme(pick);
    expect(contrast(t.fill, t.onFill)).toBeGreaterThan(4.5);
    for (const side of ["dark", "light"] as const) {
      const { ink, muted, ...surfaces } = t[side];
      for (const surface of Object.values(surfaces)) {
        expect(contrast(ink, surface)).toBeGreaterThan(4.5);
        expect(contrast(body[side], surface)).toBeGreaterThan(7);
        expect(contrast(muted, surface)).toBeGreaterThan(4.5);
      }
    }
  });
  it("leaves a red looking red", () => {
    const { fill } = accentTheme("#e5383b");
    expect(contrast(fill, "#e5383b")).toBeLessThan(1.25);
  });
});
