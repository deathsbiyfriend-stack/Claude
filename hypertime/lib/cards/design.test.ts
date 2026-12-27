import { describe, expect, it } from "vitest";
import { contrast, READABLE } from "../accent";
import { fromCode, toCode } from "./code";
import { cardVars, DEFAULT_DESIGN, designSchema, isLegible, legibility, madeLegible, notYours, readDesign, startingDesign, type Design } from "./design";
import { paletteFrom, shuffled } from "./mix";
import { colorsOf, PALETTES, STARTERS } from "./palettes";

const HEX = /^#[0-9a-f]{6}$/;
const none = new Set<string>();

describe("a design", () => {
  it("starts out valid, readable and free", () => {
    for (const d of [DEFAULT_DESIGN, startingDesign("#1fb25a"), startingDesign("#FFFFFF"), startingDesign("nonsense")]) {
      expect(designSchema.safeParse(d).success).toBe(true);
      expect(isLegible(d)).toBe(true);
      expect(notYours(d, none, 0)).toEqual([]);
    }
  });
  it("offers starters and colour sets that anybody can wear and read", () => {
    for (const s of STARTERS) {
      const d = { ...DEFAULT_DESIGN, ...s.design };
      expect(designSchema.safeParse(d).success, s.name).toBe(true);
      expect(notYours(d, none, 0), s.name).toEqual([]);
      expect(isLegible(d), s.name).toBe(true);
    }
    for (const p of PALETTES) expect(isLegible({ ...DEFAULT_DESIGN, ...colorsOf(p) }), p.name).toBe(true);
  });
  it("takes colour codes in any case, and turns away anything else", () => {
    expect(designSchema.parse({ ...DEFAULT_DESIGN, accent: " #FFC629 " }).accent).toBe("#ffc629");
    for (const accent of ["ffc629", "#fff", "red", "#ffc629;background:url(//x)", ""]) expect(designSchema.safeParse({ ...DEFAULT_DESIGN, accent }).success, accent).toBe(false);
  });
  it("keeps what it can of a stored design, and replaces only what no longer exists", () => {
    const old = { ...DEFAULT_DESIGN, accent: "#123456", frame: "since-removed", title: "Kept", extra: 1 };
    expect(readDesign(old)).toEqual({ ...DEFAULT_DESIGN, accent: "#123456", title: "Kept" });
    for (const junk of [null, 7, "x", []]) expect(readDesign(junk)).toEqual(DEFAULT_DESIGN);
  });
  it("names the pieces somebody does not have", () => {
    const d: Design = { ...DEFAULT_DESIGN, frame: "circle", aura: "omega", plate: "bar" };
    expect(notYours(d, none, 1).map((p) => p.key)).toEqual(["circle", "omega"]);
    expect(notYours(d, new Set(["card-frame-circle"]), 7)).toEqual([]);
  });
});

describe("words that can be read", () => {
  const faint = { ink: "#777777", paper: "#707070", paper2: "#0a0a0a", fill: "fade" as const };
  it("notices when they cannot", () => {
    expect(legibility(faint)).toBeLessThan(1.5);
    expect(isLegible({ ...faint, ink: "#ffffff", paper: "#000000" })).toBe(true);
  });
  it("fixes them in one go, even when the background goes from white to black", () => {
    for (const d of [faint, { ink: "#ff0000", paper: "#ffffff", paper2: "#000000", fill: "split" as const }, { ink: "#fefefe", paper: "#ffffff", paper2: "#ffffff", fill: "solid" as const }]) expect(isLegible(madeLegible(d))).toBe(true);
  });
  it("leaves them alone when they already can", () => expect(madeLegible(DEFAULT_DESIGN)).toBe(DEFAULT_DESIGN));
  it("draws coloured words in a shade that shows up, and keeps the real colour for shapes", () => {
    const vars = cardVars({ ...DEFAULT_DESIGN, accent: "#101830", paper: "#121d4b", paper2: "#0a1130" });
    expect(vars["--c-accent"]).toBe("#101830");
    expect(Math.min(contrast(vars["--c-accent-ink"], "#121d4b"), contrast(vars["--c-accent-ink"], "#0a1130"))).toBeGreaterThanOrEqual(READABLE);
  });
});

describe("a style code", () => {
  const mine: Design = { ...DEFAULT_DESIGN, accent: "#ff00aa", frame: "hex", aura: "rain", caps: true, title: "Mine", quote: "Not for sharing", song: "/audio/x.mp3", portrait: { picture: "0194f6d0-0000-7000-8000-000000000000", x: 0.1, y: 0.1, zoom: 2 } };
  it("carries the style across and leaves the personal things behind", () => {
    const theirs: Design = { ...DEFAULT_DESIGN, title: "Theirs", accent: "#000000" };
    const got = fromCode(`  ${toCode(mine)}\n`, theirs)!;
    expect(got).toEqual({ ...mine, title: "Theirs", quote: "", song: "", portrait: theirs.portrait });
    expect(atob(toCode(mine).slice(6).replace(/-/g, "+").replace(/_/g, "/"))).not.toContain("sharing");
  });
  it("turns away anything that is not one", () => {
    for (const text of ["", "hyper:", "hyper:!!!", `hyper:${btoa("[1]")}`, `hyper:${btoa("7")}`, "hello", `hyper:${"a".repeat(3000)}`]) expect(fromCode(text, mine), text.slice(0, 20)).toBeNull();
  });
  it("cannot be used to slip something in", () => {
    const sly = `hyper:${btoa(JSON.stringify({ accent: "red;}", title: "Injected", frame: "circle", __proto__: { a: 1 } }))}`;
    expect(fromCode(sly, mine)).toMatchObject({ accent: DEFAULT_DESIGN.accent, title: "Mine", frame: "circle" });
  });
});

describe("colours made up on the spot", () => {
  const fill = (...rgba: number[]) => Array.from({ length: 400 }, () => rgba).flat();
  it("follows a picture", () => {
    const green = paletteFrom([...fill(20, 160, 60, 255), ...fill(200, 30, 30, 255).slice(0, 400)]);
    const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    expect(channel(green.accent, 1)).toBeGreaterThan(channel(green.accent, 0));
    expect(channel(green.accent2, 0)).toBeGreaterThan(channel(green.accent2, 1));
  });
  it("copes with grey, clear and empty pictures", () => {
    for (const pixels of [fill(128, 128, 128, 255), fill(255, 0, 0, 0), []]) {
      const p = paletteFrom(pixels);
      for (const c of [p.accent, p.accent2, p.glow, p.ink, p.paper, p.paper2]) expect(c).toMatch(HEX);
      expect(isLegible({ ...DEFAULT_DESIGN, ...p })).toBe(true);
    }
  });
  it("surprises people only with what they can wear", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) {
      const d = shuffled({ ...DEFAULT_DESIGN, title: "Kept" }, none, 2, random);
      expect(designSchema.safeParse(d).success).toBe(true);
      expect(notYours(d, none, 2)).toEqual([]);
      expect(d.title).toBe("Kept");
    }
  });
});
