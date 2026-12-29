import { z } from "zod";
import { FONT_KEYS, type FontKey } from "../fonts";

/** How the inside of a comic looks. Every tab of the Interior Studio changes one part of this. Safe in the browser. */

export const SHAPES = {
  STANDARD: { name: "Standard", about: "The size of a comic from the shop.", ratio: 6.625 / 10.25, text: 2.35, wide: false },
  WIDESCREEN: { name: "Widescreen", about: "Sixteen by nine, like a film.", ratio: 16 / 9, text: 1.42, wide: true },
  SQUARE: { name: "Square", about: "As wide as it is tall.", ratio: 1, text: 2, wide: false },
  TABLOID: { name: "Tabloid", about: "Big pages, for big pictures.", ratio: 10 / 14, text: 2.15, wide: false },
  VERTICAL_STRIP: { name: "Vertical strip", about: "Three times as tall as it is wide. Made for a phone.", ratio: 1 / 3, text: 4.1, wide: false },
} as const;
export type Shape = keyof typeof SHAPES;

/** Each panel as column, row, width and height, on a grid of its own. A wide page has its panels the other way round. */
type Cells = { cols: number; rows: number; cells: [col: number, row: number, w: number, h: number][] };
const even = (across: number, down: number): Cells => ({ cols: across, rows: down, cells: Array.from({ length: across * down }, (_, i) => [i % across, Math.floor(i / across), 1, 1]) });
export const GRIDS: Record<Grid, { name: string; about: string; tall: Cells; wide?: Cells; /** Panels as tall as what is in them, one under the other. */ flows?: true }> = {
  CLASSIC_6: { name: "Classic six", about: "Two across, three down.", tall: even(2, 3), wide: even(3, 2) },
  CLASSIC_9: { name: "Nine-panel grid", about: "Three by three. Every beat counts.", tall: even(3, 3) },
  SPLASH: { name: "Splash", about: "One panel, one page.", tall: even(1, 1) },
  TWIN: { name: "Twin", about: "Two halves of one page.", tall: even(1, 2), wide: even(2, 1) },
  TRIPTYCH: { name: "Triptych", about: "Three bands.", tall: even(1, 3), wide: even(3, 1) },
  ASYMMETRIC_4: { name: "Big left", about: "One tall panel, and three beside it.", tall: { cols: 5, rows: 3, cells: [[0, 0, 3, 3], [3, 0, 2, 1], [3, 1, 2, 1], [3, 2, 2, 1]] } },
  ASYMMETRIC_5: { name: "Two over three", about: "Two on top, three below.", tall: { cols: 6, rows: 5, cells: [[0, 0, 3, 3], [3, 0, 3, 3], [0, 3, 2, 2], [2, 3, 2, 2], [4, 3, 2, 2]] } },
  CINEMATIC_2: { name: "Cinematic", about: "Two wide shots, with room above and below.", tall: { cols: 1, rows: 12, cells: [[0, 1, 1, 5], [0, 6, 1, 5]] }, wide: { cols: 1, rows: 2, cells: [[0, 0, 1, 1], [0, 1, 1, 1]] } },
  Z_FLOW: { name: "Z", about: "Four panels that pull the eye across, down and across.", tall: { cols: 5, rows: 2, cells: [[0, 0, 3, 1], [3, 0, 2, 1], [0, 1, 2, 1], [2, 1, 3, 1]] } },
  WEBTOON: { name: "Scroll", about: "One under the other, each as tall as it has to be.", tall: even(1, 4), flows: true },
};
export type Grid = "CLASSIC_6" | "CLASSIC_9" | "SPLASH" | "TWIN" | "TRIPTYCH" | "ASYMMETRIC_4" | "ASYMMETRIC_5" | "CINEMATIC_2" | "Z_FLOW" | "WEBTOON";
export const GRID_KEYS = Object.keys(GRIDS) as [Grid, ...Grid[]];
export const SHAPE_KEYS = Object.keys(SHAPES) as [Shape, ...Shape[]];

export const GUTTERS = { thin: { name: "Thin", size: 0.7 }, medium: { name: "Medium", size: 1.6 }, thick: { name: "Thick", size: 3 } } as const;
export const GUTTER_COLORS = { white: "White", black: "Black", paper: "Paper", accent: "Accent" } as const;
export const BORDERS = { none: "None", thin: "Thin", thick: "Thick", double: "Double", rough: "Rough", glow: "Glow" } as const;
export const PAGE_BORDERS = { none: "None", thin: "Thin", thick: "Thick", ornate: "Ornate" } as const;
export const PAPERS = { white: { name: "White", hex: "#fbfbf8" }, cream: { name: "Cream", hex: "#f5ecd4" }, black: { name: "Black", hex: "#0c0c10" }, newsprint: { name: "Newsprint", hex: "#e8dcc0" } } as const;
export const TONES = { dots: "Halftone dots", lines: "Speed lines", grain: "Grain", none: "Flat" } as const;
export const GRADES = { full: "Full colour", muted: "Faded", duo: "Two colours", mono: "Black and white" } as const;
export const CREDIT_STYLES = { bullpen: "The Bullpen", boxed: "Boxed", plain: "Plain" } as const;
export const IMPRINT_MARKS = { classic: "Classic", modern: "Modern", retro: "Retro" } as const;
export const NUMBER_STYLES = { plain: "Plain", circle: "In a circle", box: "In a box" } as const;
export const BARCODES = { bars: "Bars", city: "Skyline", none: "None" } as const;
export const VOICES = {
  DIALOGUE: { name: "Speech", sample: '"We should go."' },
  THOUGHT: { name: "Thoughts", sample: "*Not again.*" },
  WHISPER: { name: "Whispers", sample: "(Stay down.)" },
  NARRATION: { name: "Narration", sample: "–Meanwhile, across the bay…–" },
  SCREAM: { name: "Screams", sample: "!!GET DOWN!!" },
  SFX: { name: "Sound effects", sample: "[KRAKOOM!]" },
  TEXT: { name: "Captions", sample: "The rain does not stop." },
} as const;
export type Voice = keyof typeof VOICES;

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour.").transform((v) => v.toLowerCase());
const font = z.enum(FONT_KEYS);
const line = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);
const voice = z.object({ font, fill: color, ink: color, line: color });

/** Each part by itself, because every tab saves only its own. */
export const PARTS = {
  page: z.object({
    shape: z.enum(SHAPE_KEYS),
    grid: z.enum(GRID_KEYS),
    gutter: z.enum(keys(GUTTERS)),
    gutterColor: z.enum(keys(GUTTER_COLORS)),
    border: z.enum(keys(BORDERS)),
    radius: z.number().int().min(0).max(16),
    pageBorder: z.enum(keys(PAGE_BORDERS)),
    paper: z.enum(keys(PAPERS)),
  }),
  splash: z.object({ on: z.boolean() }),
  recap: z.object({ on: z.boolean(), heading: line(40) }),
  credits: z.object({ on: z.boolean(), style: z.enum(keys(CREDIT_STYLES)), heading: line(40) }),
  lettering: z.object({
    DIALOGUE: voice,
    THOUGHT: voice,
    WHISPER: voice,
    NARRATION: voice,
    SCREAM: voice,
    SFX: voice,
    TEXT: voice,
    capitals: z.boolean(),
    arc: z.number().int().min(0).max(30),
    shadow: z.boolean(),
  }),
  ads: z.object({ on: z.boolean(), next: z.boolean(), subscribe: z.boolean(), letters: z.boolean(), event: z.boolean(), others: z.array(z.uuid()).max(4, "Pick at most four other runs.") }),
  pinUps: z.object({ on: z.boolean() }),
  soapbox: z.object({ on: z.boolean(), heading: line(40) }),
  house: z.object({
    accent: color,
    second: color,
    ink: color,
    /** What an empty stretch of panel is painted in. */
    sky: color,
    heading: font,
    body: font,
    tone: z.enum(keys(TONES)),
    grade: z.enum(keys(GRADES)),
    faces: z.boolean(),
  }),
} as const;
export type PartKey = keyof typeof PARTS;
export const interiorSchema = z.object(PARTS);
export type Interior = z.output<typeof interiorSchema>;
export const PART_KEYS = Object.keys(PARTS) as [PartKey, ...PartKey[]];

export const dressSchema = z.object({
  mark: z.enum(keys(IMPRINT_MARKS)),
  price: line(16),
  coverDate: line(24),
  number: z.enum(keys(NUMBER_STYLES)),
  barcode: z.enum(keys(BARCODES)),
  rating: z.boolean(),
});
export type Dress = z.output<typeof dressSchema>;
export const DEFAULT_DRESS: Dress = { mark: "classic", price: "10 CENTS", coverDate: "", number: "plain", barcode: "bars", rating: true };

const say = (font: FontKey, fill: string, ink: string, edge = ink) => ({ font, fill, ink, line: edge });
const BACK = {
  splash: { on: true },
  recap: { on: true, heading: "Previously" },
  credits: { on: true, style: "bullpen" as const, heading: "The Bullpen" },
  ads: { on: true, next: true, subscribe: true, letters: true, event: true, others: [] },
  pinUps: { on: true },
  soapbox: { on: true, heading: "The Soapbox" },
};

/** Six places to start from. They go into the database as they are here, and everything in them can be changed afterwards. */
export const PRESETS: { key: string; name: string; about: string; config: Interior; dress: Partial<Dress> }[] = [
  {
    key: "CLASSIC_70S",
    name: "Classic 70s",
    about: "Newsprint, yellow captions and halftone dots.",
    dress: { mark: "retro", price: "25 CENTS", number: "box" },
    config: {
      ...BACK,
      page: { shape: "STANDARD", grid: "CLASSIC_6", gutter: "medium", gutterColor: "paper", border: "thin", radius: 0, pageBorder: "none", paper: "newsprint" },
      lettering: {
        DIALOGUE: say("bubble", "#fffdf5", "#1a1410"),
        THOUGHT: say("bubble", "#fffdf5", "#3a3028", "#1a1410"),
        WHISPER: say("bubble", "#fffdf5", "#5a4f45", "#5a4f45"),
        NARRATION: say("bubble", "#ffd95a", "#1a1410"),
        SCREAM: say("splash", "#fff3b0", "#b3141c", "#1a1410"),
        SFX: say("splash", "#ffcc1f", "#d1242b", "#1a1410"),
        TEXT: say("bubble", "#fbe9b0", "#1a1410"),
        capitals: true,
        arc: 14,
        shadow: true,
      },
      house: { accent: "#d1242b", second: "#1f5fae", ink: "#1a1410", sky: "#f2b84b", heading: "splash", body: "bubble", tone: "dots", grade: "full", faces: true },
    },
  },
  {
    key: "MODERN_DIGITAL",
    name: "Modern digital",
    about: "Clean, dark and sharp, for a screen.",
    dress: { mark: "modern", price: "$4.99", number: "plain" },
    config: {
      ...BACK,
      page: { shape: "STANDARD", grid: "ASYMMETRIC_5", gutter: "thin", gutterColor: "black", border: "none", radius: 0, pageBorder: "none", paper: "black" },
      lettering: {
        DIALOGUE: say("bubble", "#ffffff", "#0d1020"),
        THOUGHT: say("bubble", "#dfe8ff", "#0d1020", "#8fa6e0"),
        WHISPER: say("bubble", "#eef1f8", "#5a6480", "#8a94ad"),
        NARRATION: say("clean", "#0d1020", "#ffffff", "#3fa7f5"),
        SCREAM: say("splash", "#ffffff", "#e5383b", "#0d1020"),
        SFX: say("splash", "#3fa7f5", "#ffffff", "#0d1020"),
        TEXT: say("clean", "#131a33", "#eaf0ff", "#2b3a6b"),
        capitals: false,
        arc: 6,
        shadow: true,
      },
      house: { accent: "#3fa7f5", second: "#e64998", ink: "#eaf0ff", sky: "#1c2a55", heading: "clean", body: "clean", tone: "none", grade: "full", faces: true },
    },
  },
  {
    key: "NOIR",
    name: "Noir",
    about: "Black, white, and one red thing.",
    dress: { mark: "modern", price: "", number: "plain", barcode: "none" },
    config: {
      ...BACK,
      page: { shape: "STANDARD", grid: "TRIPTYCH", gutter: "medium", gutterColor: "black", border: "thin", radius: 0, pageBorder: "none", paper: "black" },
      lettering: {
        DIALOGUE: say("bubble", "#ffffff", "#000000"),
        THOUGHT: say("typewriter", "#1a1a1a", "#d8d8d8", "#6a6a6a"),
        WHISPER: say("bubble", "#e9e9e9", "#555555", "#555555"),
        NARRATION: say("typewriter", "#000000", "#ffffff", "#ffffff"),
        SCREAM: say("splash", "#ffffff", "#b10f1f", "#000000"),
        SFX: say("splash", "#b10f1f", "#ffffff", "#000000"),
        TEXT: say("typewriter", "#f1f1ee", "#111111", "#111111"),
        capitals: false,
        arc: 4,
        shadow: true,
      },
      house: { accent: "#c4162a", second: "#8f8f8f", ink: "#f1f1ee", sky: "#2a2a2c", heading: "typewriter", body: "typewriter", tone: "lines", grade: "mono", faces: true },
    },
  },
  {
    key: "NEW_52",
    name: "New 52",
    about: "Loud colours, broken grids, thick lines.",
    dress: { mark: "modern", price: "$2.99", number: "box" },
    config: {
      ...BACK,
      page: { shape: "STANDARD", grid: "Z_FLOW", gutter: "thin", gutterColor: "white", border: "thick", radius: 0, pageBorder: "none", paper: "white" },
      lettering: {
        DIALOGUE: say("bubble", "#ffffff", "#101010"),
        THOUGHT: say("bubble", "#e8f0ff", "#16254d", "#16254d"),
        WHISPER: say("bubble", "#f4f4f4", "#6d6d6d", "#6d6d6d"),
        NARRATION: say("clean", "#0a3a8c", "#ffffff", "#0a3a8c"),
        SCREAM: say("splash", "#ffe600", "#c20d0d", "#101010"),
        SFX: say("splash", "#ff5a1f", "#ffffff", "#101010"),
        TEXT: say("clean", "#eef3ff", "#101010", "#0a3a8c"),
        capitals: false,
        arc: 12,
        shadow: true,
      },
      house: { accent: "#0a5fd0", second: "#ff5a1f", ink: "#101010", sky: "#8fc0ff", heading: "future", body: "clean", tone: "lines", grade: "full", faces: true },
    },
  },
  {
    key: "INDIE_ZINE",
    name: "Indie zine",
    about: "A marker, a photocopier and a long night.",
    dress: { mark: "retro", price: "FREE", number: "circle", barcode: "none" },
    config: {
      ...BACK,
      page: { shape: "SQUARE", grid: "ASYMMETRIC_4", gutter: "thick", gutterColor: "paper", border: "rough", radius: 4, pageBorder: "none", paper: "cream" },
      credits: { on: true, style: "plain", heading: "Made by" },
      soapbox: { on: true, heading: "From the kitchen table" },
      lettering: {
        DIALOGUE: say("hand", "#ffffff", "#22201c"),
        THOUGHT: say("hand", "#fff6e0", "#4a463e", "#22201c"),
        WHISPER: say("hand", "#ffffff", "#7a746a", "#7a746a"),
        NARRATION: say("marker", "#fff6e0", "#22201c", "#22201c"),
        SCREAM: say("marker", "#ffffff", "#22201c"),
        SFX: say("marker", "#2f8f7f", "#fff6e0", "#22201c"),
        TEXT: say("hand", "#fffaf0", "#22201c", "#b9ae98"),
        capitals: false,
        arc: 8,
        shadow: false,
      },
      house: { accent: "#2f8f7f", second: "#e0703a", ink: "#22201c", sky: "#d9e6dc", heading: "marker", body: "hand", tone: "grain", grade: "duo", faces: true },
    },
  },
  {
    key: "SILVER_AGE",
    name: "Silver Age",
    about: "Bright skies, big captions, and a gasp on every page.",
    dress: { mark: "classic", price: "12 CENTS", number: "plain" },
    config: {
      ...BACK,
      page: { shape: "STANDARD", grid: "CLASSIC_6", gutter: "medium", gutterColor: "white", border: "thick", radius: 0, pageBorder: "thin", paper: "cream" },
      lettering: {
        DIALOGUE: say("bubble", "#ffffff", "#10131f"),
        THOUGHT: say("bubble", "#ffffff", "#10131f"),
        WHISPER: say("bubble", "#ffffff", "#4c5570", "#4c5570"),
        NARRATION: say("bubble", "#ffe14d", "#10131f"),
        SCREAM: say("splash", "#ffffff", "#d3202a", "#10131f"),
        SFX: say("splash", "#d3202a", "#ffe14d", "#10131f"),
        TEXT: say("bubble", "#fff2a8", "#10131f"),
        capitals: true,
        arc: 18,
        shadow: true,
      },
      house: { accent: "#d3202a", second: "#1d62c9", ink: "#10131f", sky: "#8fd0f5", heading: "splash", body: "bubble", tone: "dots", grade: "full", faces: true },
    },
  },
];
export const DEFAULT_PRESET = PRESETS[0];

/** What is saved, on top of the preset it began with, so that a part added later is never missing. */
export function readInterior(saved: unknown, base: Interior = DEFAULT_PRESET.config): Interior {
  const from = saved && typeof saved === "object" ? (saved as Record<string, unknown>) : {};
  return Object.fromEntries(
    PART_KEYS.map((key) => {
      const merged = { ...(base[key] as object), ...((from[key] as object) ?? {}) };
      const read = PARTS[key].safeParse(merged);
      return [key, read.success ? read.data : base[key]];
    }),
  ) as Interior;
}
export function readDress(saved: unknown): Dress {
  const read = dressSchema.safeParse({ ...DEFAULT_DRESS, ...((saved as object) ?? {}) });
  return read.success ? read.data : DEFAULT_DRESS;
}

/** Every font the inside asks for, for checking that its owner has them. */
export const fontsOf = (interior: Pick<Interior, "house" | "lettering">): FontKey[] => [...new Set([interior.house.heading, interior.house.body, ...(Object.keys(VOICES) as Voice[]).map((v) => interior.lettering[v].font)])];
