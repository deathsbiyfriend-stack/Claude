import { describe, expect, it } from "vitest";
import { FONTS } from "../fonts";
import { composeIssue, cost, fillPages, layout, splitSegment, type IssueParts, type Scene } from "./compose";
import { fontsOf, GRID_KEYS, GRIDS, interiorSchema, PRESETS, readInterior, SHAPE_KEYS, SHAPES } from "./interior";
import { paragraphs, letterParagraph } from "./lettering";

const speaker = { id: "a", name: "Batman", pictures: [], color: null };
const scene = (id: string, text: string): Scene => ({ id, speaker, paragraphs: paragraphs(text).map(letterParagraph) });
const LONG = Array.from({ length: 24 }, (_, i) => `Paragraph ${i} starts here. "We keep going, whatever it takes," he says. ${"The rain does not stop, and neither does he. ".repeat(4)}`).join("\n\n");
const interior = PRESETS[0].config;
const page = (grid: (typeof GRID_KEYS)[number], shape: (typeof SHAPE_KEYS)[number] = "STANDARD") => ({ page: { ...interior.page, grid, shape } });
const said = (pages: ReturnType<typeof fillPages>) => pages.flatMap((p) => p.panels.flatMap((x) => x.segments.map((s) => s.content))).join(" ");

describe("filling pages", () => {
  it.each(GRID_KEYS)("%s has room for its panels on every page shape", (grid) => {
    for (const shape of SHAPE_KEYS) {
      const { boxes, height, margin } = layout(shape, grid, "thick");
      for (const b of boxes) {
        expect(b.w).toBeGreaterThan(12);
        expect(b.x + b.w).toBeLessThanOrEqual(100 - margin + 0.01);
        expect(b.y + b.h).toBeLessThanOrEqual(height - margin + 0.01);
        expect(b.room).toBeGreaterThanOrEqual(60);
      }
    }
  });
  it("puts six panels on a page of the classic grid, and keeps every word in order", () => {
    const pages = fillPages([scene("1", LONG), scene("2", "Short.")], page("CLASSIC_6"));
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.every((p) => p.panels.length === 6)).toBe(true);
    const words = (t: string) => t.match(/[\p{L}\p{N}]+/gu);
    expect(words(said(pages))).toEqual(words(`${LONG} Short.`.replace(/\n/g, " ")));
  });
  it("never puts more in a panel than fits", () => {
    for (const grid of GRID_KEYS) for (const shape of SHAPE_KEYS) {
      const { boxes } = layout(shape, grid, "medium");
      for (const p of fillPages([scene("1", LONG)], page(grid, shape))) p.panels.forEach((x, i) => expect(x.segments.reduce((n, s) => n + cost(s), 0)).toBeLessThanOrEqual(boxes[i].room + 40));
    }
  });
  it("starts a new panel for every post, and marks the first one", () => {
    const [first] = fillPages([scene("1", "One."), scene("2", "Two.")], page("CLASSIC_6"));
    expect(first.panels.map((x) => x.opens)).toEqual([true, true, false, false, false, false]);
    expect(first.panels.map((x) => x.quiet)).toEqual([false, false, true, true, true, true]);
  });
  it("does not add quiet panels to a page that scrolls", () => {
    expect(fillPages([scene("1", "One.")], page("WEBTOON"))[0].panels).toHaveLength(1);
  });
  it("splits one enormous paragraph, and one enormous sentence", () => {
    const pages = fillPages([scene("1", "word ".repeat(2000)), scene("2", "x".repeat(3000))], page("CLASSIC_9"));
    expect(said(pages).replace(/\s/g, "").length).toBe(4 * 2000 + 3000);
  });
  it("cuts at the end of a sentence when it can", () => {
    const [a, b] = splitSegment({ type: "TEXT", content: "The first one is here. The second one follows it. And a third." }, 80);
    expect(a.content).toBe("The first one is here. The second one follows it.");
    expect(b?.content).toBe("And a third.");
  });
  it("remembers how far along each panel is", () => {
    const at = fillPages([scene("1", LONG)], page("CLASSIC_6")).flatMap((p) => p.panels.map((x) => x.at));
    expect(at[0]).toBe(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

describe("putting an issue together", () => {
  const parts: IssueParts<string, string> = { issueId: "i", scenes: [scene("1", LONG)], hasSplash: true, hasRecap: true, hasWriter: true, ads: { mid: ["mid"], end: ["next"], back: ["back"] }, pinUps: ["pin"], hasTeaser: true, hasLetters: true, hasSoapbox: true };
  const kinds = (p: Partial<typeof parts> = {}, i = interior) => composeIssue({ ...parts, ...p }, i).map((x) => x.kind).filter((k, n, all) => k !== all[n - 1]);
  it("follows the order of a real comic", () => {
    expect(kinds()).toEqual(["cover", "splash", "recap", "credits", "panels", "ad", "panels", "ad", "pinup", "teaser", "letters", "soapbox", "ad"]);
  });
  it("leaves out what is empty or switched off", () => {
    expect(kinds({ hasSplash: false, hasWriter: false, pinUps: [], hasLetters: false })).toEqual(["cover", "recap", "panels", "ad", "panels", "ad", "teaser", "soapbox", "ad"]);
    expect(kinds({}, { ...interior, ads: { ...interior.ads, on: false }, recap: { ...interior.recap, on: false }, soapbox: { ...interior.soapbox, on: false } })).toEqual(["cover", "splash", "credits", "panels", "pinup", "teaser", "letters"]);
  });
  it("puts the first post in the first panel, not on the splash", () => {
    const first = composeIssue(parts, interior).find((p) => p.kind === "panels");
    expect(first?.kind === "panels" && first.page.panels[0].segments[0].content).toContain("Paragraph 0");
  });
});

describe("house styles", () => {
  it("has six presets that are complete, with free fonts only", () => {
    expect(PRESETS.map((p) => p.key)).toEqual(["CLASSIC_70S", "MODERN_DIGITAL", "NOIR", "NEW_52", "INDIE_ZINE", "SILVER_AGE"]);
    for (const p of PRESETS) {
      expect(interiorSchema.parse(p.config)).toEqual(p.config);
      for (const key of fontsOf(p.config)) expect(FONTS.find((f) => f.key === key)?.price).toBeUndefined();
    }
  });
  it("reads what is saved, and falls back where it cannot", () => {
    const read = readInterior({ page: { grid: "TWIN" }, house: { accent: "red" }, lettering: null });
    expect(read.page).toEqual({ ...interior.page, grid: "TWIN" });
    expect(read.house).toEqual(interior.house);
    expect(read.lettering).toEqual(interior.lettering);
    expect(readInterior(null)).toEqual(interior);
  });
  it("names every shape and grid", () => {
    for (const s of SHAPE_KEYS) expect(SHAPES[s].name).toBeTruthy();
    for (const g of GRID_KEYS) expect(GRIDS[g].tall.cells.length).toBeGreaterThan(0);
  });
});
