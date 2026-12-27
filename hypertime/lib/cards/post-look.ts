import { z } from "zod";
import { FONT_KEYS, fontOf, mayUse, type Font } from "../fonts";
import { keysOf } from "./catalog";
import { CORNERS, FILLS, hex, pick, PLAIN_SHOT, shot, STRENGTHS } from "./fields";

/**
 * How the box around a character's writing looks: in a thread, and while its player writes in it. Kept inside the
 * design of each look, so a disguise or a fight can have a box of its own. post-style.ts turns it into colours.
 */
export const MODES = { plain: "Like the forum", card: "Match the card", own: "Your own" } as const;
export const RINGS = { none: "None", line: "Line", double: "Double", dashed: "Dashed", dotted: "Dotted", gradient: "Two colours", glow: "Glowing", brackets: "Corners only", side: "Down one side" } as const;
export const RING_WIDTHS = { thin: "Thin", medium: "Medium", thick: "Thick" } as const;
export const PLACES = { behind: "Behind everything", top: "Across the top" } as const;
/** How much of the background colour lies over a picture. */
export const VEILS = { light: "Light", medium: "Medium", heavy: "Heavy" } as const;
export const POST_SIZES = { small: "Small", normal: "Normal", big: "Big" } as const;
export const SPACINGS = { tight: "Tight", normal: "Normal", airy: "Airy" } as const;
export const POST_SIDES = { left: "Left", center: "Centre", right: "Right", justify: "Both edges" } as const;
export const POST_COLORS = {
  paper: { name: "Background", does: "Behind the writing" },
  paper2: { name: "Background, other end", does: "Where a fade or a split goes to" },
  ink: { name: "Writing", does: "Every word that has no colour of its own" },
  accent: { name: "Main colour", does: "The ring, links and headings" },
  accent2: { name: "Second colour", does: "The other end of a two-colour ring" },
  glow: { name: "Glow", does: "The light of a glowing ring" },
} as const;
export type PostColorKey = keyof typeof POST_COLORS;

const shape = {
  mode: pick(MODES),
  paper: hex,
  paper2: hex,
  ink: hex,
  accent: hex,
  accent2: hex,
  glow: hex,
  fill: pick(FILLS),
  texture: z.enum(keysOf("texture")),
  textureStrength: pick(STRENGTHS),
  picture: shot,
  place: pick(PLACES),
  veil: pick(VEILS),
  ring: pick(RINGS),
  ringWidth: pick(RING_WIDTHS),
  corners: pick(CORNERS),
  // From here on it is about the words, which count whatever the box looks like.
  font: z.enum(FONT_KEYS),
  headFont: z.enum(FONT_KEYS),
  headColor: z.boolean(),
  size: pick(POST_SIZES),
  spacing: pick(SPACINGS),
  side: pick(POST_SIDES),
  dropCap: z.boolean(),
};
const whole = z.object(shape);
export type PostLook = z.infer<typeof whole>;

export const DEFAULT_POST: PostLook = {
  mode: "plain", paper: "#121d4b", paper2: "#0a1130", ink: "#eef2ff", accent: "#ffc629", accent2: "#2f6fe0", glow: "#5aa2ff", fill: "solid", texture: "none", textureStrength: "normal",
  picture: PLAIN_SHOT, place: "behind", veil: "medium", ring: "none", ringWidth: "medium", corners: "soft",
  font: "book", headFont: "clean", headColor: false, size: "normal", spacing: "normal", side: "left", dropCap: false,
};
/** A studio that was open since before posts had a look sends none, and that is fine. */
export const postSchema = whole.default(DEFAULT_POST);
/** Anything missing, or since removed, falls back on its own. */
export const storedPost = z.object(Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, (schema as z.ZodType).catch(DEFAULT_POST[key as keyof PostLook])]))).catch(DEFAULT_POST) as unknown as z.ZodType<PostLook>;

/** The fonts this character speaks in that their player does not have. */
export const fontsNotYours = (p: PostLook, owned: ReadonlySet<string>): Font[] => [...new Set([p.font, p.headFont])].flatMap((key) => fontOf(key) ?? []).filter((f) => !mayUse(f, owned));
export const changedWords = (p: PostLook) => (["font", "headFont", "headColor", "size", "spacing", "side", "dropCap"] as const).some((key) => p[key] !== DEFAULT_POST[key]);
