import { z } from "zod";
import { contrast, mix, nudge, READABLE } from "../accent";
import { tidySong, youtubeVideo } from "../youtube";
import { keysOf, mayWear, PART_KEYS, pieceOf, type Piece } from "./catalog";
import { SHAPES, type Shape } from "./frames";

/** Every choice on a card that costs nothing. What the shop, a rank or staff can add is in catalog.ts. */
export const LAYOUTS = { classic: "Classic", poster: "Poster", banner: "Banner" } as const;
export const FILLS = { solid: "Solid", fade: "Fade", diagonal: "Diagonal", glow: "Spotlight", split: "Split" } as const;
export const FILTERS = { none: "As it is", vivid: "Vivid", faded: "Faded", mono: "Black and white", noir: "Noir", duotone: "Duotone", warm: "Warm", cold: "Cold", comic: "Comic print" } as const;
export const LINES = { none: "None", thin: "Thin", medium: "Medium", thick: "Thick" } as const;
export const STRENGTHS = { soft: "Soft", normal: "Normal", strong: "Strong" } as const;
export const LETTERINGS = { masthead: "Masthead", wide: "Widescreen", story: "Storybook", comic: "Comic", future: "Future", monument: "Monument", typewriter: "Typewriter", marker: "Marker", gothic: "Gothic", horror: "Horror", pixel: "Pixel" } as const;
export const EFFECTS = { plain: "Plain", color: "Coloured", gradient: "Gradient", outline: "Outline", comic: "Comic", glow: "Glow", shine: "Shine", chrome: "Chrome" } as const;
export const ALIGNS = { left: "Left", center: "Centre" } as const;
export const CORNERS = { square: "Square", soft: "Soft", round: "Round", cut: "Cut" } as const;
export const EDGES = { none: "None", line: "Line", double: "Double", dashed: "Dashed", gradient: "Two colours", glow: "Glowing" } as const;
export const NAMES = { alias: "Hero name", name: "Real name", both: "Both" } as const;
export const STATS = { bars: "Bars", blocks: "Blocks", radar: "Web", numbers: "Numbers", none: "Hidden" } as const;
export const CRESTS = { none: "None", corner: "In the corner", behind: "Behind everything" } as const;
export const COLORS = {
  accent: { name: "Main colour", does: "Frame, name and bars" },
  accent2: { name: "Second colour", does: "Details and the other end of a fade" },
  glow: { name: "Glow", does: "Auras and light" },
  ink: { name: "Text", does: "Every word on the card" },
  paper: { name: "Background", does: "Behind everything" },
  paper2: { name: "Background, other end", does: "Where a fade or a split goes to" },
} as const;
export type ColorKey = keyof typeof COLORS;
export const LIMITS = { title: 40, status: 90, quote: 180, name: 24, alt: 200 } as const;

const pick = <T extends Record<string, unknown>>(options: T) => z.enum(Object.keys(options) as [keyof T & string, ...(keyof T & string)[]]);
const hex = z.string().trim().toLowerCase().regex(/^#[0-9a-f]{6}$/, "Colours look like #1a2b3c.");
const words = (max: number, label: string) => z.string().trim().max(max, `${label} can be at most ${max} characters.`);
const at = z.number().min(0).max(1);
const shot = z.object({ picture: z.uuid().nullable(), x: at, y: at, zoom: z.number().min(1).max(4) });

/** Checked again here because lib/schemas.ts would bring the whole character sheet into the browser with it. */
const song = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || youtubeVideo(v) !== null || /^\/audio\/[a-z0-9-]+\.mp3$/.test(v) || /^https:\/\/\S+\.(mp3|ogg|oga|m4a|aac|wav|flac|opus)(\?\S*)?$/i.test(v), "Use a link to a YouTube video, or a direct https link to an audio file.")
  .overwrite((v) => (v ? tidySong(v) : v));

const shape = {
  layout: pick(LAYOUTS),
  accent: hex,
  accent2: hex,
  glow: hex,
  ink: hex,
  paper: hex,
  paper2: hex,
  fill: pick(FILLS),
  portrait: shot,
  /** Behind the top of the card. No picture means no banner. */
  banner: shot,
  filter: pick(FILTERS),
  shape: pick(SHAPES),
  frame: z.enum(keysOf("frame")),
  line: pick(LINES),
  aura: z.enum(keysOf("aura")),
  auraStrength: pick(STRENGTHS),
  hover: z.enum(keysOf("hover")),
  texture: z.enum(keysOf("texture")),
  textureStrength: pick(STRENGTHS),
  plate: z.enum(keysOf("plate")),
  lettering: pick(LETTERINGS),
  effect: pick(EFFECTS),
  caps: z.boolean(),
  align: pick(ALIGNS),
  corners: pick(CORNERS),
  edge: pick(EDGES),
  names: pick(NAMES),
  title: words(LIMITS.title, "The title"),
  status: words(LIMITS.status, "The status"),
  quote: words(LIMITS.quote, "The quote"),
  song,
  stats: pick(STATS),
  crest: pick(CRESTS),
  showRank: z.boolean(),
  showTeam: z.boolean(),
};
export const designSchema = z.object(shape);
export type Design = z.infer<typeof designSchema>;

const PLAIN_SHOT = { picture: null, x: 0.5, y: 0.3, zoom: 1 };
export const DEFAULT_DESIGN: Design = {
  layout: "classic", accent: "#ffc629", accent2: "#2f6fe0", glow: "#5aa2ff", ink: "#eef2ff", paper: "#121d4b", paper2: "#0a1130", fill: "fade",
  portrait: PLAIN_SHOT, banner: PLAIN_SHOT, filter: "none", shape: "tall", frame: "square", line: "medium", aura: "none", auraStrength: "normal", hover: "lift",
  texture: "none", textureStrength: "normal", plate: "none", lettering: "masthead", effect: "plain", caps: false, align: "left", corners: "soft", edge: "none",
  names: "alias", title: "", status: "", quote: "", song: "", stats: "bars", crest: "none", showRank: true, showTeam: true,
};

/** What a card looks like before anybody has designed it. Their team's colour shows through. */
export const startingDesign = (teamColor?: string | null): Design => (teamColor && hex.safeParse(teamColor).success ? { ...DEFAULT_DESIGN, accent: teamColor.toLowerCase(), accent2: mix(teamColor, "#ffffff", 0.45), glow: teamColor.toLowerCase(), paper: mix("#121d4b", teamColor, 0.14), paper2: mix("#0a1130", teamColor, 0.08) } : DEFAULT_DESIGN);

/** Stored as plain JSON. Anything missing, or since removed, falls back on its own, and the rest is kept. */
const stored = z.object(Object.fromEntries(Object.entries(shape).map(([key, schema]) => [key, (schema as z.ZodType).catch(DEFAULT_DESIGN[key as keyof Design])])));
export const readDesign = (value: unknown): Design => stored.parse(value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Design;

/** The pieces this design uses. */
export const wearing = (d: Design): Piece[] => PART_KEYS.flatMap((part) => pieceOf(part, d[part]) ?? []);
/** Those among them this player does not have. */
export const notYours = (d: Design, owned: ReadonlySet<string>, rankOrder: number) => wearing(d).filter((p) => !mayWear(p, owned, rankOrder));

// ---- Colour

const papers = (d: Pick<Design, "paper" | "paper2" | "fill">) => (d.fill === "solid" ? [d.paper] : [d.paper, d.paper2]);
/** The worst contrast between the words and what is behind them. */
export const legibility = (d: Pick<Design, "ink" | "paper" | "paper2" | "fill">) => Math.min(...papers(d).map((p) => contrast(d.ink, p)));
export const isLegible = (d: Pick<Design, "ink" | "paper" | "paper2" | "fill">) => legibility(d) >= READABLE;

/** Their own text colour, moved as little as it takes. When both ends of a fade cannot be read at once, the other end moves instead. */
export function madeLegible<T extends Pick<Design, "ink" | "paper" | "paper2" | "fill">>(d: T): T {
  if (isLegible(d)) return d;
  const surfaces = papers(d);
  const worst = (ink: string) => Math.min(...surfaces.map((p) => contrast(ink, p)));
  const end = worst("#ffffff") >= worst("#000000") ? "#ffffff" : "#000000";
  const ink = nudge(d.ink, end, surfaces, READABLE + 0.1);
  if (worst(ink) >= READABLE) return { ...d, ink };
  const away = end === "#ffffff" ? "#000000" : "#ffffff";
  return { ...d, ink, paper: nudge(d.paper, away, [ink], READABLE + 0.1), paper2: nudge(d.paper2, away, [ink], READABLE + 0.1) };
}

const best = (surface: string) => (contrast("#0b0f1c", surface) >= contrast("#ffffff", surface) ? "#0b0f1c" : "#ffffff");
/** Everything app/cards.css draws with. Colours used for words are moved until they can be read; colours used for shapes are left alone. */
export function cardVars(d: Design): Record<`--${string}`, string> {
  const surfaces = papers(d);
  const light = contrast("#ffffff", d.paper) < contrast("#000000", d.paper);
  const towards = light ? "#000000" : "#ffffff";
  return {
    "--c-accent": d.accent,
    "--c-second": d.accent2,
    "--c-glow": d.glow,
    "--c-ink": d.ink,
    "--c-paper": d.paper,
    "--c-paper2": d.fill === "solid" ? d.paper : d.paper2,
    "--c-accent-ink": nudge(d.accent, towards, surfaces, READABLE + 0.1),
    "--c-second-ink": nudge(d.accent2, towards, surfaces, READABLE + 0.1),
    "--c-on-accent": best(d.accent),
    "--c-quiet": mix(d.ink, d.paper, 0.28),
    // The site's own name effects read these two.
    "--gold": d.accent,
    "--gold-ink": nudge(d.accent, towards, surfaces, READABLE + 0.1),
    "--foreground": d.ink,
    // Which way "stand out more" lies: towards white on a dark card, towards black on a light one.
    "--c-far": towards,
  };
}
export type { Shape };
