import { z } from "zod";

/** Everything a player can choose for their own profile without paying. Animated scenes are shop items. */
export const NAME_STYLES = { plain: "Plain", color: "Colour", comic: "Comic", glow: "Glow", shine: "Shine" } as const;
export const LETTERINGS = { masthead: "Masthead", wide: "Widescreen", story: "Storybook" } as const;
export const FRAMES = { circle: "Circle", hexagon: "Hexagon", shield: "Shield", panel: "Panel", burst: "Burst" } as const;
export const BACKDROPS = { none: "None", halftone: "Halftone", speed: "Speed lines", grid: "Blueprint" } as const;
export const TAGLINE_MAX = 80;

const keys = <T extends Record<string, string>>(options: T) => Object.keys(options) as [keyof T & string, ...(keyof T & string)[]];
const accent = z.string().regex(/^#[0-9a-f]{6}$/).nullable();
const name = z.enum(keys(NAME_STYLES));
const lettering = z.enum(keys(LETTERINGS));
const frame = z.enum(keys(FRAMES));
const backdrop = z.enum(keys(BACKDROPS));

/** What the customize page sends. `scene` is a shop item the player owns, or null for none. */
export const styleSchema = z.object({
  accent,
  name,
  lettering,
  frame,
  backdrop,
  tagline: z.string().trim().max(TAGLINE_MAX, `Your line can be at most ${TAGLINE_MAX} characters.`),
  scene: z.uuid().nullable(),
});

export type ProfileStyle = Omit<z.infer<typeof styleSchema>, "scene">;

/** Stored as plain JSON. Anything missing or unknown falls back on its own, and the rest is kept. */
const stored = z.object({
  accent: accent.catch(null),
  name: name.catch("plain"),
  lettering: lettering.catch("masthead"),
  frame: frame.catch("circle"),
  backdrop: backdrop.catch("none"),
  tagline: z.string().max(TAGLINE_MAX).catch(""),
});
export const readStyle = (value: unknown): ProfileStyle => stored.parse(value ?? {});
export const DEFAULT_STYLE = readStyle({});
