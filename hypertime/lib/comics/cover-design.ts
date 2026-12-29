import { z } from "zod";
import { LOGO_FONTS, WARPS } from "./letters";

/** A cover is ten layers, each in its own slot. This is what is saved. lib/comics/cover-draw.ts turns it into a picture. Safe in the browser. */
export const COVER = { width: 1000, height: 1500 } as const;

export const BACKDROPS = { solid: "One colour", gradient: "Two colours", rays: "Rays", dots: "Halftone sky", leak: "Light leak", stars: "Stars", city: "Skyline" } as const;
export const MASKS = { none: "Whole cover", fade: "Fades out below", circle: "In a circle", slant: "Cut at an angle", strips: "Three strips", window: "In a window" } as const;
export const COVER_GRADES = { full: "Full colour", muted: "Faded", duo: "Two colours", mono: "Black and white", sketch: "Pencil" } as const;
export const CAST_SLOTS = { bottom: "Along the bottom", side: "Down the side", top: "Under the title", row: "Across the middle" } as const;
export const CAST_SHAPES = { box: "Boxes", circle: "Circles", slant: "Slanted" } as const;
export const LOGO_EFFECTS = { flat: "Flat", outlined: "Outlined", gradient: "Two colours", metallic: "Metal", chrome: "Chrome", embossed: "Embossed", extrude: "3D block", glow: "Glow" } as const;
export const LOGO_PLACES = { top: "Top", middle: "Middle", bottom: "Bottom" } as const;
export const DRESS_PLACES = { corner: "Corner box", strip: "Strip along the top", foot: "Box below", quiet: "Just the number" } as const;
export const TEASERS = { none: "None", burst: "Burst", ribbon: "Ribbon", box: "Caption box" } as const;
export const BORDER_KINDS = { none: "None", thin: "Thin line", thick: "Thick line", double: "Double line", panel: "Bevelled", hud: "Targeting", ornate: "Ornate", film: "Film strip" } as const;

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "Choose a colour.").transform((v) => v.toLowerCase());
const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);
const share = z.number().int().min(0).max(100);

export const LAYERS = {
  backdrop: z.object({ kind: z.enum(keys(BACKDROPS)), from: color, to: color }),
  art: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), zoom: z.number().min(1).max(4), mask: z.enum(keys(MASKS)), grade: z.enum(keys(COVER_GRADES)) }),
  cast: z.object({ ids: z.array(z.uuid()).max(7, "Seven faces fit at most."), slot: z.enum(keys(CAST_SLOTS)), shape: z.enum(keys(CAST_SHAPES)) }),
  effects: z.object({ dots: share, grain: share, lines: share, shade: share, wash: share, washColor: color }),
  logo: z.object({
    text: text(60),
    kicker: text(50),
    subtitle: text(70),
    font: z.enum(keys(LOGO_FONTS)),
    effect: z.enum(keys(LOGO_EFFECTS)),
    fill: color,
    to: color,
    stroke: color,
    shadow: color,
    warp: z.enum(keys(WARPS)),
    bend: share,
    size: z.number().int().min(40).max(100),
    place: z.enum(keys(LOGO_PLACES)),
  }),
  /** An empty price or date is taken from the run. */
  dress: z.object({ place: z.enum(keys(DRESS_PLACES)), number: text(6), price: text(16), date: text(24), paper: color, ink: color }),
  credits: z.object({ on: z.boolean(), text: text(140), ink: color }),
  variant: z.object({ text: text(60) }),
  teaser: z.object({ kind: z.enum(keys(TEASERS)), text: text(70), fill: color, ink: color, side: z.enum(["left", "right"]) }),
  border: z.object({ kind: z.enum(keys(BORDER_KINDS)), color }),
} as const;
export type LayerKey = keyof typeof LAYERS;
export const LAYER_KEYS = Object.keys(LAYERS) as [LayerKey, ...LayerKey[]];
export const coverSchema = z.object({ ...LAYERS, /** A trade paperback has a volume instead of a number, and no price or barcode. */ book: z.boolean() });
export type CoverDesign = z.output<typeof coverSchema>;

const plain = {
  art: { x: 0.5, y: 0.38, zoom: 1, mask: "none", grade: "full" },
  cast: { ids: [], slot: "bottom", shape: "box" },
  effects: { dots: 0, grain: 0, lines: 0, shade: 0, wash: 0, washColor: "#1d3b8f" },
  credits: { on: true, text: "", ink: "#ffffff" },
  variant: { text: "" },
  teaser: { kind: "none", text: "", fill: "#ffd400", ink: "#c1121f", side: "right" },
  book: false,
} as const;

type Look = Omit<CoverDesign, "logo" | "book" | "dress"> & { logo: Omit<CoverDesign["logo"], "text" | "kicker" | "subtitle"> & { kicker?: string }; dress: Omit<CoverDesign["dress"], "number" | "price" | "date"> };
const look = (l: Partial<Look> & Pick<Look, "backdrop" | "logo" | "dress" | "border">): Look => ({ ...structuredClone(plain), ...l }) as Look;

/** Nine covers that are finished already. Choosing one fills every slot, and leaves the words, the art and the faces as they are. */
export const TEMPLATES = {
  GOLDEN: {
    name: "Golden Age",
    about: "Ten cents, and the whole world on it.",
    look: look({
      backdrop: { kind: "rays", from: "#f6c21c", to: "#e8590c" },
      effects: { dots: 45, grain: 30, lines: 0, shade: 0, wash: 10, washColor: "#f0c060" },
      logo: { font: "titan", effect: "outlined", fill: "#d7141a", to: "#ff7a1a", stroke: "#fff4d6", shadow: "#14213d", warp: "arch", bend: 45, size: 96, place: "top" },
      dress: { place: "strip", paper: "#fff4d6", ink: "#14213d" },
      teaser: { kind: "box", text: "", fill: "#fff4d6", ink: "#14213d", side: "left" },
      border: { kind: "thin", color: "#fff4d6" },
    }),
  },
  SILVER: {
    name: "Silver Age",
    about: "A corner box, a burst, and a caption that gasps.",
    look: look({
      backdrop: { kind: "gradient", from: "#5bc0f8", to: "#eaf6ff" },
      effects: { dots: 25, grain: 12, lines: 0, shade: 0, wash: 0, washColor: "#5bc0f8" },
      logo: { font: "comic", effect: "extrude", fill: "#ffe01b", to: "#ff9f1c", stroke: "#10131f", shadow: "#d3202a", warp: "arch", bend: 30, size: 100, place: "top" },
      dress: { place: "corner", paper: "#ffffff", ink: "#10131f" },
      teaser: { kind: "burst", text: "1st issue!", fill: "#d3202a", ink: "#ffe01b", side: "right" },
      border: { kind: "none", color: "#10131f" },
    }),
  },
  BRONZE: {
    name: "Bronze Age",
    about: "Moody, painted, and a little too serious.",
    look: look({
      backdrop: { kind: "gradient", from: "#3a1d0f", to: "#d97a26" },
      effects: { dots: 0, grain: 45, lines: 0, shade: 55, wash: 28, washColor: "#8a3b12" },
      logo: { font: "blocky", effect: "gradient", fill: "#ffd166", to: "#e4572e", stroke: "#1b0f08", shadow: "#000000", warp: "none", bend: 0, size: 100, place: "top" },
      dress: { place: "corner", paper: "#f3e2c0", ink: "#2a1508" },
      credits: { on: true, text: "", ink: "#ffe6b8" },
      teaser: { kind: "box", text: "", fill: "#ffd166", ink: "#2a1508", side: "left" },
      border: { kind: "none", color: "#1b0f08" },
    }),
  },
  MODERN: {
    name: "Modern",
    about: "Sleek, metal, and a lot of sky.",
    look: look({
      backdrop: { kind: "gradient", from: "#0b1437", to: "#3f63f0" },
      art: { x: 0.5, y: 0.38, zoom: 1, mask: "fade", grade: "full" },
      effects: { dots: 0, grain: 8, lines: 0, shade: 40, wash: 0, washColor: "#0b1437" },
      logo: { font: "headline", effect: "metallic", fill: "#dfe7f5", to: "#7f93b8", stroke: "#0b1437", shadow: "#000000", warp: "slant", bend: 55, size: 96, place: "top" },
      dress: { place: "foot", paper: "#ffffff", ink: "#0b1437" },
      border: { kind: "none", color: "#ffffff" },
    }),
  },
  CONTEMPORARY: {
    name: "Contemporary",
    about: "Big art, small type, no shouting.",
    look: look({
      backdrop: { kind: "leak", from: "#101018", to: "#e07a5f" },
      effects: { dots: 0, grain: 18, lines: 0, shade: 60, wash: 0, washColor: "#101018" },
      logo: { font: "titan", effect: "flat", fill: "#ffffff", to: "#d9d9d9", stroke: "#000000", shadow: "#000000", warp: "none", bend: 0, size: 82, place: "bottom" },
      dress: { place: "quiet", paper: "#ffffff", ink: "#101018" },
      border: { kind: "none", color: "#ffffff" },
    }),
  },
  NOIR: {
    name: "Noir",
    about: "It rained the whole time.",
    look: look({
      backdrop: { kind: "city", from: "#08080a", to: "#5a5a60" },
      art: { x: 0.5, y: 0.38, zoom: 1, mask: "none", grade: "mono" },
      effects: { dots: 0, grain: 40, lines: 0, shade: 85, wash: 0, washColor: "#08080a" },
      logo: { font: "gothic", effect: "flat", fill: "#d3142a", to: "#5e0610", stroke: "#000000", shadow: "#000000", warp: "none", bend: 0, size: 94, place: "top" },
      dress: { place: "quiet", paper: "#f1f1ee", ink: "#08080a" },
      border: { kind: "thin", color: "#f1f1ee" },
    }),
  },
  INDIE: {
    name: "Indie",
    about: "Two colours and one enormous title.",
    look: look({
      backdrop: { kind: "solid", from: "#f4efe4", to: "#e0703a" },
      art: { x: 0.5, y: 0.38, zoom: 1, mask: "circle", grade: "duo" },
      effects: { dots: 0, grain: 25, lines: 0, shade: 0, wash: 0, washColor: "#2f8f7f" },
      logo: { font: "brush", effect: "flat", fill: "#22201c", to: "#e0703a", stroke: "#f4efe4", shadow: "#e0703a", warp: "none", bend: 0, size: 100, place: "bottom" },
      dress: { place: "quiet", paper: "#22201c", ink: "#f4efe4" },
      credits: { on: true, text: "", ink: "#22201c" },
      border: { kind: "none", color: "#22201c" },
    }),
  },
  ENSEMBLE: {
    name: "Ensemble",
    about: "Everybody gets a box.",
    look: look({
      backdrop: { kind: "dots", from: "#7b1fa2", to: "#ffb703" },
      cast: { ids: [], slot: "bottom", shape: "slant" },
      effects: { dots: 0, grain: 8, lines: 25, shade: 30, wash: 0, washColor: "#7b1fa2" },
      logo: { font: "headline", effect: "extrude", fill: "#ffffff", to: "#ffb703", stroke: "#1a0f2b", shadow: "#ffb703", warp: "grow", bend: 35, size: 94, place: "top" },
      dress: { place: "strip", paper: "#1a0f2b", ink: "#ffffff" },
      border: { kind: "thick", color: "#ffffff" },
    }),
  },
  EVENT: {
    name: "Event",
    about: "The skies are red. You know what that means.",
    look: look({
      backdrop: { kind: "stars", from: "#2b0208", to: "#ff2b2b" },
      art: { x: 0.5, y: 0.38, zoom: 1, mask: "none", grade: "full" },
      effects: { dots: 0, grain: 15, lines: 55, shade: 50, wash: 22, washColor: "#c1121f" },
      logo: { font: "future", effect: "chrome", fill: "#ffffff", to: "#ff5a3c", stroke: "#1a0206", shadow: "#ff2b2b", warp: "bulge", bend: 50, size: 98, place: "middle", kicker: "The crossover event" },
      dress: { place: "strip", paper: "#c1121f", ink: "#ffffff" },
      teaser: { kind: "ribbon", text: "", fill: "#ffffff", ink: "#c1121f", side: "left" },
      border: { kind: "none", color: "#ffffff" },
    }),
  },
} as const satisfies Record<string, { name: string; about: string; look: Look }>;
export type TemplateKey = keyof typeof TEMPLATES;
export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as [TemplateKey, ...TemplateKey[]];

/** A new cover from a template, or an old one in another template's clothes. */
export function fromTemplate(key: TemplateKey, keep: { title: string; design?: CoverDesign }): CoverDesign {
  const l: Look = structuredClone(TEMPLATES[key].look);
  const old = keep.design;
  return {
    ...l,
    art: { ...l.art, ...(old && { x: old.art.x, y: old.art.y, zoom: old.art.zoom }) },
    cast: { ...l.cast, ids: old?.cast.ids ?? [] },
    logo: { ...l.logo, text: old?.logo.text ?? keep.title.slice(0, 60), subtitle: old?.logo.subtitle ?? "", kicker: old?.logo.kicker || l.logo.kicker || "" },
    dress: { ...l.dress, number: old?.dress.number ?? "1", price: old?.dress.price ?? "", date: old?.dress.date ?? "" },
    credits: { ...l.credits, text: old?.credits.text ?? "" },
    variant: old?.variant ?? { text: "" },
    teaser: { ...l.teaser, text: old?.teaser.text || l.teaser.text },
    book: old?.book ?? false,
  };
}

/** What is saved, with anything that is missing or broken taken from a template. */
export function readCover(saved: unknown, layout: string, title: string): CoverDesign {
  const base = fromTemplate(layout in TEMPLATES ? (layout as TemplateKey) : "SILVER", { title });
  const from = (saved ?? {}) as Record<string, unknown>;
  const layers = Object.fromEntries(
    LAYER_KEYS.map((key) => {
      const read = LAYERS[key].safeParse({ ...(base[key] as object), ...((from[key] as object) ?? {}) });
      return [key, read.success ? read.data : base[key]];
    }),
  );
  return { ...(layers as unknown as CoverDesign), book: from.book === true };
}
