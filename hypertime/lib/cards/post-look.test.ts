import { describe, expect, it } from "vitest";
import { contrast, mix } from "../accent";
import { fromCode, toCode } from "./code";
import { DEFAULT_DESIGN, designSchema, lapsedOn, notYours, readDesign, withoutBorrowed, type Design } from "./design";
import { shuffled, shuffledPost } from "./mix";
import { PALETTES } from "./palettes";
import { DEFAULT_POST, fontsNotYours, POST_COLORS, RINGS, type PostLook } from "./post-look";
import { POST_STARTERS } from "./post-starters";
import { paintOf, postStyle, readable, SHOWS, TINT } from "./post-style";

const withPost = (post: Partial<PostLook>, card: Partial<Design> = {}): Design => ({ ...DEFAULT_DESIGN, ...card, post: { ...DEFAULT_POST, ...post } });
const PICTURE = { picture: "7d4f9d4e-0f0b-4c55-9d0e-0b9f7f1f2a3b", x: 0.5, y: 0.5, zoom: 1 };
const nothing = new Set<string>();

describe("how a post looks", () => {
  it("changes nothing for anybody who has not touched it", () => {
    expect(postStyle(DEFAULT_DESIGN)).toBeNull();
    // Every look saved before posts had one.
    const { post, ...old } = DEFAULT_DESIGN;
    expect(post.mode).toBe("plain");
    expect(readDesign({ ...old, accent: "#112233" })).toEqual({ ...DEFAULT_DESIGN, accent: "#112233" });
    expect(designSchema.parse(old)).toEqual(DEFAULT_DESIGN);
  });
  it("keeps the rest when one stored choice no longer exists", () => {
    expect(readDesign({ ...DEFAULT_DESIGN, post: { ...DEFAULT_POST, mode: "own", ring: "barbed wire", paper: "red", ink: "#abcdef" } }).post).toEqual({ ...DEFAULT_POST, mode: "own", ink: "#abcdef" });
    expect(readDesign({ ...DEFAULT_DESIGN, post: "nonsense" }).post).toEqual(DEFAULT_POST);
  });
  it("follows the card when it matches it", () => {
    const card = { paper: "#14245e", paper2: "#0b1236", accent: "#e23b3b", edge: "glow", corners: "cut", texture: "brick" } as const;
    expect(paintOf(withPost({ mode: "card", paper: "#ffffff" }, card))).toMatchObject({ paper: "#14245e", accent: "#e23b3b", ring: "glow", corners: "cut", texture: "brick" });
    expect(postStyle(withPost({ mode: "card" }, { ...card, lettering: "horror" }))!.vars["--head-font"]).toContain("Creepster");
    expect(postStyle(withPost({ mode: "card", headFont: "pixel" }, { ...card, lettering: "horror" }))!.vars["--head-font"]).toContain("Silkscreen");
  });
  it("can change only the words, and leave the box alone", () => {
    const style = postStyle(withPost({ font: "typewriter", side: "justify", size: "big" }))!;
    expect(style.paint).toBeNull();
    expect(style.vars).toEqual({ "--story-font": '"Special Elite", monospace', "--story-scale": "1.140", "--story-side": "justify" });
  });
});

describe("being able to read it", () => {
  const COLORS = ["#ffffff", "#000000", "#ff0000", "#00ff00", "#0000ff", "#808080", "#ffff00", "#7f3fbf", "#2f6fe0", "#c98a5b"];
  const check = (post: Partial<PostLook>) => {
    const { paint } = readable(paintOf(withPost({ mode: "own", ...post }))!);
    const { vars } = postStyle(withPost({ mode: "own", ...post }))!;
    // The background itself, and the picture at its brightest and darkest, measured apart from the code that is being tested.
    const papers = paint.fill === "solid" ? [paint.paper] : [paint.paper, paint.paper2];
    const real = [...papers, ...(paint.picture.picture ? papers.flatMap((p) => [mix(p, "#ffffff", SHOWS[paint.veil]), mix(p, "#000000", SHOWS[paint.veil])]) : []), ...(paint.texture !== "none" ? papers.map((p) => mix(p, paint.accent, TINT[paint.textureStrength])) : [])];
    for (const name of ["--foreground", "--muted-foreground", "--link", "--gold-ink", "--crimson-ink", "--good"] as const) for (const s of real) expect(contrast(vars[name], s), `${name} on ${s} with ${JSON.stringify(post)}`).toBeGreaterThanOrEqual(4.49);
  };
  it("holds for any two backgrounds and any colour of writing", () => {
    for (const paper of COLORS) for (const paper2 of COLORS) for (const ink of ["#000000", "#ffffff", "#808080", "#ff00aa"]) check({ paper, paper2, ink, fill: "fade" });
  });
  it("holds over textures and pictures", () => {
    for (const paper of COLORS) for (const accent of COLORS) for (const veil of ["light", "medium", "heavy"] as const) check({ paper, accent, ink: "#777777", texture: "brick", textureStrength: "strong", picture: PICTURE, veil });
  });
  it("leaves colours that already work exactly as they were picked", () => {
    for (const { name, ...colors } of PALETTES) {
      const { paint, moved } = readable(paintOf(withPost({ mode: "own", ...colors }))!);
      expect([paint.ink, paint.paper, moved], name).toEqual([colors.ink, colors.paper, false]);
    }
    expect(readable(paintOf(withPost({ mode: "own", paper: "#111111", ink: "#222222" }))!).moved).toBe(true);
  });
  it("keeps a colour for single words light on a dark box and dark on a light one", () => {
    const range = (paper: string) => { const { vars } = postStyle(withPost({ mode: "own", paper }))!; return [Number(vars["--ink-low"]), Number(vars["--ink-high"])]; };
    expect(range("#0b0c0f")[0]).toBeGreaterThan(0.55);
    expect(range("#0b0c0f")[1]).toBe(1);
    expect(range("#ffffff")[0]).toBe(0);
    expect(range("#ffffff")[1]).toBeLessThan(0.62);
  });
});

describe("what somebody owns", () => {
  const d = withPost({ mode: "own", texture: "runes", font: "neon", headFont: "royal" }, { frame: "circle" });
  it("counts the texture and the fonts of a post", () => {
    expect(notYours(d, nothing, 1).map((p) => p.sku)).toEqual(["card-frame-circle", "card-texture-runes"]);
    expect(notYours({ ...d, texture: "runes" }, nothing, 1).map((p) => p.sku)).toEqual(["card-frame-circle", "card-texture-runes"]);
    expect(notYours(withPost({ texture: "runes" }), nothing, 1)).toEqual([]);
    expect(fontsNotYours(d.post, nothing).map((f) => f.key)).toEqual(["neon", "royal"]);
    expect(fontsNotYours(d.post, new Set(["font-neon", "font-royal"]))).toEqual([]);
  });
  it("puts back whatever was only being tried on", () => {
    const before = withPost({ texture: "grid", font: "horror" }, { frame: "arch" });
    const kept = withoutBorrowed(d, before, nothing, 1);
    expect([kept.frame, kept.post.texture, kept.post.font, kept.post.headFont]).toEqual(["arch", "grid", "horror", "clean"]);
    expect(notYours(kept, nothing, 1)).toEqual([]);
    const all = new Set(["card-frame-circle", "card-texture-runes", "font-neon", "font-royal"]);
    expect(withoutBorrowed(d, before, all, 1)).toEqual(d);
  });
  it("never swaps a borrowed piece for them once the loan is over", () => {
    const was = withPost({}, { frame: "guardian", aura: "motes" });
    expect(lapsedOn(was, was, nothing).map((p) => p.key)).toEqual(["guardian", "motes"]);
    expect(withoutBorrowed(was, was, nothing, 1)).toEqual(was);
    // Taking it off is their choice, and trying one on without boosting is still only trying it on.
    const off = { ...was, frame: "square" as const };
    expect(withoutBorrowed(off, was, nothing, 1).frame).toBe("square");
    expect(withoutBorrowed(was, off, nothing, 1).frame).toBe("square");
    expect(lapsedOn(was, was, new Set(["card-frame-guardian", "card-aura-motes"]))).toEqual([]);
  });
});

describe("sharing and shuffling", () => {
  it("puts the box in a code, without the picture", () => {
    const d = withPost({ mode: "own", ring: "gradient", paper: "#123456", picture: PICTURE });
    const mine = withPost({ picture: { ...PICTURE, x: 0.1 } });
    expect(fromCode(toCode(d), mine)!.post).toEqual({ ...d.post, picture: mine.post.picture });
  });
  it("leaves the box alone when a code says nothing about it", () => {
    const mine = withPost({ mode: "own", ring: "glow" });
    expect(fromCode(toCode({ ...DEFAULT_DESIGN, accent: "#123456" }), mine)).toEqual({ ...mine, accent: "#123456" });
  });
  it("is not touched by a surprise", () => {
    const mine = withPost({ mode: "own", ring: "glow" });
    expect(shuffled(mine, nothing, 1).post).toEqual(mine.post);
  });
  it("has a surprise of its own, made of what they have", () => {
    for (let i = 0; i < 60; i++) {
      const post = shuffledPost({ ...DEFAULT_POST, picture: PICTURE, font: "typewriter" }, nothing, 1);
      expect([post.mode, post.picture, post.font]).toEqual(["own", PICTURE, "typewriter"]);
      expect([...notYours(withPost(post), nothing, 1), ...fontsNotYours(post, nothing)]).toEqual([]);
    }
  });
  it("only starts people off with what is free and can be read", () => {
    for (const { name, post } of POST_STARTERS) {
      const d = withPost({ mode: "own", ...post });
      expect(designSchema.safeParse(d).success, name).toBe(true);
      expect([...notYours(d, nothing, 1), ...fontsNotYours(d.post, nothing)], name).toEqual([]);
      expect(readable(paintOf(d)!).moved, name).toBe(false);
    }
  });
  it("gives every colour and ring a name", () => {
    expect(Object.values(POST_COLORS).every((c) => c.name && c.does)).toBe(true);
    expect(new Set(Object.values(RINGS)).size).toBe(Object.keys(RINGS).length);
  });
});
