import type { ColorKey, Design } from "./design";

export type Palette = { name: string } & Record<ColorKey, string>;
const p = (name: string, accent: string, accent2: string, glow: string, ink: string, paper: string, paper2: string): Palette => ({ name, accent, accent2, glow, ink, paper, paper2 });

/** Six colours that go together. All of them can be read as they are. */
export const PALETTES: Palette[] = [
  p("Kryptonian Crimson", "#e23b3b", "#f4c21b", "#ff7a4d", "#f4f1ff", "#14245e", "#0b1236"),
  p("Gotham Slate", "#f2c21b", "#5d6b85", "#8fa3c8", "#e9edf5", "#1a1f2c", "#0b0e15"),
  p("Oan Green", "#3ba55d", "#b8f5cb", "#7dffb0", "#e6f0e8", "#0b1a0f", "#1b3a24"),
  p("Sinestro Yellow", "#ffd21f", "#ff9d00", "#fff07a", "#fff8dc", "#241c02", "#0f0b00"),
  p("Amazon Bronze", "#d9963a", "#b3252f", "#ffcf85", "#fff3e0", "#33120f", "#1a0a14"),
  p("Speed Force", "#ff3b30", "#ffd60a", "#ffe45c", "#fff4ee", "#3d0808", "#1c0203"),
  p("Atlantean Deep", "#f39a2d", "#2fc6b0", "#4be3d3", "#e4fbf8", "#05303b", "#021720"),
  p("Fortress Ice", "#1377c9", "#7ed3ff", "#c4f1ff", "#0b2236", "#eaf7ff", "#c4e4f7"),
  p("Daily Planet", "#b3202c", "#2b2b2b", "#d8c9a3", "#1c1a17", "#f3ead7", "#e2d4b7"),
  p("Doctor’s Gold", "#f1c232", "#2e63c4", "#ffe38a", "#fdf6df", "#0f2350", "#1c1236"),
  p("Raven Violet", "#a77bff", "#3d2a7a", "#c9aaff", "#f0eaff", "#1a1038", "#0a0618"),
  p("Rooftop Blue", "#3ea6ff", "#1c4f9c", "#7cc7ff", "#e8f3ff", "#0c1424", "#04070e"),
  p("Star Sapphire", "#ff5fb0", "#8b3dff", "#ff9bd2", "#fff0f8", "#3a0b33", "#170521"),
  p("Joker’s Wild", "#8ee03c", "#9c3bd6", "#c4ff7a", "#f3ffe6", "#2a1040", "#0d1a08"),
  p("Diamond and Club", "#ff4757", "#18a0fb", "#ffb3c0", "#fff1f3", "#2a0c1c", "#081a33"),
  p("Apokolips", "#ff5a1f", "#7a0c0c", "#ffae42", "#ffeadd", "#240504", "#0a0202"),
  p("Red Rage", "#ff2d2d", "#ff8a65", "#ff6b4a", "#ffeceb", "#2b0000", "#120000"),
  p("Blue Hope", "#4f8dff", "#a8d8ff", "#9fc6ff", "#eef5ff", "#07206a", "#041035"),
  p("Black Lantern", "#c9ced6", "#4b5563", "#ffffff", "#eef0f3", "#0b0c0f", "#1b1d22"),
  p("Martian Red", "#5fce6f", "#c1440e", "#f28f5b", "#fdeee6", "#3b130a", "#180805"),
  p("Swamp", "#9bcf53", "#5c7a2e", "#d5f59a", "#f1f8e4", "#17240d", "#0a1207"),
  p("Titans Tower", "#ff7043", "#36c5b1", "#ffc371", "#fff5ee", "#122b3a", "#0a1722"),
];

/** Just the six colours, without the name. */
export const colorsOf = ({ accent, accent2, glow, ink, paper, paper2 }: Palette): Record<ColorKey, string> => ({ accent, accent2, glow, ink, paper, paper2 });

/** Whole looks to begin from, made only of things everybody has. */
export type Starter = { name: string; about: string; design: Partial<Design> };
const of = (name: string) => colorsOf(PALETTES.find((x) => x.name === name)!);
export const STARTERS: Starter[] = [
  { name: "Trading card", about: "Clean and bright.", design: { ...of("Kryptonian Crimson"), layout: "classic", fill: "diagonal", frame: "rounded", line: "thick", plate: "bar", lettering: "masthead", effect: "plain", corners: "round", edge: "double", stats: "bars", align: "center", caps: true, texture: "none", filter: "none" } },
  { name: "Front page", about: "Hold the presses.", design: { ...of("Daily Planet"), layout: "classic", fill: "solid", frame: "square", line: "thin", plate: "none", lettering: "story", effect: "plain", corners: "square", edge: "line", stats: "numbers", align: "center", caps: false, texture: "halftone", textureStrength: "soft", filter: "mono" } },
  { name: "Night shift", about: "Rooftops and bad weather.", design: { ...of("Gotham Slate"), layout: "poster", fill: "fade", frame: "square", line: "none", plate: "none", lettering: "masthead", effect: "color", corners: "cut", edge: "line", stats: "blocks", align: "left", caps: true, texture: "stripes", textureStrength: "soft", filter: "noir" } },
  { name: "Mission file", about: "Eyes only.", design: { ...of("Rooftop Blue"), layout: "banner", fill: "fade", frame: "square", line: "thin", plate: "none", lettering: "future", effect: "glow", corners: "cut", edge: "dashed", stats: "radar", align: "left", caps: true, texture: "grid", textureStrength: "normal", filter: "cold" } },
  { name: "Silver age", about: "Four colours and an exclamation mark.", design: { ...of("Speed Force"), layout: "classic", fill: "split", frame: "square", line: "thick", plate: "caption", lettering: "comic", effect: "plain", corners: "square", edge: "line", stats: "bars", align: "center", caps: false, texture: "halftone", textureStrength: "strong", filter: "comic" } },
  { name: "Old magic", about: "Bound in leather.", design: { ...of("Raven Violet"), layout: "classic", fill: "glow", frame: "arch", line: "medium", plate: "none", lettering: "monument", effect: "gradient", corners: "soft", edge: "double", stats: "radar", align: "center", caps: true, texture: "none", filter: "duotone" } },
  { name: "Arcade", about: "Insert coin.", design: { ...of("Star Sapphire"), layout: "classic", fill: "diagonal", frame: "square", line: "medium", plate: "bar", lettering: "pixel", effect: "plain", corners: "square", edge: "gradient", stats: "blocks", align: "center", caps: true, texture: "grid", textureStrength: "soft", filter: "vivid" } },
  { name: "Horror show", about: "Leave the light on.", design: { ...of("Joker’s Wild"), layout: "poster", fill: "fade", frame: "square", line: "none", plate: "none", lettering: "horror", effect: "color", corners: "square", edge: "glow", stats: "none", align: "center", caps: false, texture: "none", filter: "duotone" } },
];
