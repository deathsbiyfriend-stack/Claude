/**
 * Everything a character card can be dressed in. The shop sells some pieces, a rank brings others, boosting
 * the Discord server lends a few, staff hand out some, and the rest is free: whatever has none of these terms.
 * Prices here are where an item starts: the shop's own table decides, and admins can change that.
 */
export const PARTS = {
  frame: { one: "Frame", many: "Frames", none: "Square" },
  aura: { one: "Aura", many: "Auras", none: "None" },
  hover: { one: "Touch effect", many: "Touch effects", none: "None" },
  texture: { one: "Texture", many: "Textures", none: "Plain" },
  plate: { one: "Nameplate", many: "Nameplates", none: "None" },
} as const;
export type Part = keyof typeof PARTS;
export const PART_KEYS = Object.keys(PARTS) as Part[];

/** `booster` is the lowest tier that brings it. It is only ever lent: see lib/boosters. */
type Terms = { price?: number; rank?: number; trophy?: true; booster?: 1 | 2 | 3 };
type Entry = Terms & { name: string; about: string; /** What the shop calls it, when adding "frame" or "aura" reads badly. */ full?: string };

const CATALOG = {
  frame: {
    square: { name: "Square", about: "Clean edges, nothing in the way." },
    rounded: { name: "Rounded", about: "The same, with the corners taken off." },
    arch: { name: "Cathedral", about: "A pointed window, for rooftops and gargoyles." },
    circle: { name: "Circle", about: "A coin with your face on it.", price: 100 },
    diamond: { name: "Diamond", about: "Four points and no patience.", price: 150 },
    film: { name: "Film strip", about: "One frame from the reel.", price: 200 },
    hex: { name: "Hexagon", about: "Straight off a mission screen.", price: 300 },
    shield: { name: "Shield", about: "A crest to stand behind.", price: 300 },
    burst: { name: "Comic burst", about: "The shape of a punch landing.", price: 300 },
    hud: { name: "Targeting", about: "Somebody has you in their sights.", price: 350 },
    panel: { name: "Steel panel", about: "Bevelled plate, riveted at the corners.", price: 400 },
    ring: { name: "Power ring", about: "A band of light with two bars.", price: 450 },
    torn: { name: "Torn poster", about: "Ripped off an alley wall.", price: 500 },
    crystal: { name: "Crystal", about: "Grown somewhere very cold.", price: 500 },
    ornate: { name: "Filigree", about: "Scrollwork on all four corners.", price: 800 },
    laurel: { name: "Laurel", about: "A wreath for making it past the first rank.", rank: 2 },
    temple: { name: "Temple", about: "A Greek key above and below.", rank: 3 },
    medal: { name: "Service medal", about: "A plate of chevrons for time served.", rank: 4 },
    wings: { name: "Champion’s wings", about: "Feathers on both sides.", rank: 5 },
    halo: { name: "Halo", about: "Rays, because the room noticed.", rank: 6 },
    titan: { name: "Titan’s crown", about: "Horns and a double edge.", rank: 7 },
    crest: { name: "House crest", about: "Five sides and a family name.", trophy: true },
    construct: { name: "Hard light", about: "Held together by willpower.", trophy: true },
    nightwatch: { name: "Night watch", about: "Two points above, a cape below.", trophy: true },
    patron: { name: "Patron’s Gold", about: "A gold rim, with your own colour running through it.", booster: 1 },
    guardian: { name: "Guardian’s Halo", about: "Gold light travelling around the rim.", booster: 3 },
    bash: { name: "Boost Bash", about: "Confetti and gold, from the yearly party.", trophy: true },
    slayer: { name: "Nemesis Slayer", about: "For everybody who was standing when a Nemesis was stopped.", trophy: true },
    champion: { name: "Nemesis Champion", about: "For the one who did the most to stop a Nemesis.", trophy: true },
    lord: { name: "Nemesis Lord", about: "For whoever played a Nemesis nobody could stop.", trophy: true },
  },
  aura: {
    none: { name: "None", about: "Just them." },
    ember: { name: "Embers", about: "Sparks drifting up off the edges.", price: 250 },
    static: { name: "Static", about: "Lightning that will not settle.", price: 250 },
    rain: { name: "Gotham rain", about: "It is always raining here.", price: 250 },
    scanline: { name: "Hologram", about: "A signal from somewhere far away.", price: 300 },
    frost: { name: "Frost", about: "Ice creeping in from the corners.", price: 300 },
    speed: { name: "Speed lines", about: "Standing still, only just.", price: 300 },
    tide: { name: "Tide", about: "Light through deep water.", price: 300 },
    cosmic: { name: "Cosmic", about: "Stars turning slowly behind them.", price: 400 },
    shadow: { name: "Living shadow", about: "The dark leans in.", price: 400 },
    sigil: { name: "Spell circle", about: "Two rings of writing, turning against each other.", price: 450 },
    sun: { name: "Yellow sun", about: "Warm light, breathing.", price: 500 },
    divine: { name: "Divine light", about: "Beams from directly above.", rank: 6 },
    omega: { name: "Omega", about: "A slow red pulse and cracks of light.", rank: 7 },
    motes: { name: "Gilded Motes", full: "Gilded Motes", about: "Gold dust, drifting.", booster: 1 },
    aurora: { name: "Guardian Aurora", full: "Guardian Aurora", about: "Teal and gold, folding over the city.", booster: 2 },
  },
  hover: {
    none: { name: "None", about: "Holds still." },
    lift: { name: "Lift", about: "Rises a little when touched." },
    zoom: { name: "Close-up", about: "The picture slowly moves in.", price: 100 },
    glow: { name: "Glow", about: "Light spills out around the card.", price: 150 },
    shimmer: { name: "Shimmer", about: "A line of light crosses it.", price: 300 },
    scan: { name: "Scan", about: "A beam runs from top to bottom.", price: 300 },
    spotlight: { name: "Spotlight", about: "A light that follows your pointer.", price: 300 },
    glitch: { name: "Glitch", about: "The signal breaks for a second.", price: 350 },
    tilt: { name: "Tilt", about: "Leans towards your pointer, like a card in your hand.", price: 350 },
    embers: { name: "Flare", about: "A handful of sparks go up.", price: 400 },
    gilded: { name: "Golden Shimmer", full: "Golden Shimmer", about: "A sweep of gold crosses it, corner to corner.", booster: 1 },
  },
  texture: {
    none: { name: "Plain", about: "Nothing but colour." },
    halftone: { name: "Halftone", about: "Printer’s dots." },
    stripes: { name: "Pinstripes", about: "Thin diagonal lines." },
    grid: { name: "Blueprint", about: "Squared paper." },
    carbon: { name: "Carbon weave", about: "Light, and very hard to break.", price: 100 },
    brick: { name: "Brickwork", about: "An alley you know well.", price: 120 },
    stars: { name: "Star field", about: "Small, cold and far apart.", price: 150 },
    circuit: { name: "Circuit", about: "Traces and solder.", price: 150 },
    hexmesh: { name: "Hex mesh", about: "Armour under the armour.", price: 150 },
    scales: { name: "Scales", about: "Overlapping, like mail or a mermaid.", price: 180 },
    topo: { name: "Contour map", about: "Every hill on the island.", price: 200 },
    runes: { name: "Runes", about: "Nobody has translated these yet.", price: 200 },
  },
  plate: {
    none: { name: "None", about: "Only the lettering." },
    bar: { name: "Bar", about: "A solid block of colour." },
    caption: { name: "Caption box", about: "Meanwhile, in another city." },
    slash: { name: "Slash", about: "Cut at an angle.", price: 150 },
    tape: { name: "Tape", about: "Stuck on in a hurry.", price: 150 },
    ribbon: { name: "Ribbon", about: "Folded at both ends.", price: 200 },
    glass: { name: "Glass", about: "Clear, with a bright edge.", price: 200 },
    neon: { name: "Neon", about: "A sign that hums at night.", price: 250 },
    hazard: { name: "Hazard", about: "Striped, for good reason.", price: 250 },
    metal: { name: "Engraved metal", about: "Brushed plate and two screws.", price: 300 },
    patron: { name: "Patron’s Script", about: "Gold letters between two fine lines.", booster: 2 },
    sixmonths: { name: "Half-year", about: "For six months of boosting without a break.", trophy: true },
    oneyear: { name: "Full-year", about: "For a whole year of boosting.", trophy: true },
  },
} as const satisfies Record<Part, Record<string, Entry>>;

type Catalog = typeof CATALOG;
export type FrameKey = keyof Catalog["frame"];
export type AuraKey = keyof Catalog["aura"];
export type HoverKey = keyof Catalog["hover"];
export type TextureKey = keyof Catalog["texture"];
export type PlateKey = keyof Catalog["plate"];

export type Piece = Entry & { part: Part; key: string; sku: string };
export const skuOf = (part: Part, key: string) => `card-${part}-${key}`;
export const PIECES: Piece[] = PART_KEYS.flatMap((part) => Object.entries(CATALOG[part] as Record<string, Entry>).map(([key, entry]) => ({ ...entry, part, key, sku: skuOf(part, key) })));

export const keysOf = <P extends Part>(part: P) => Object.keys(CATALOG[part]) as [keyof Catalog[P] & string, ...(keyof Catalog[P] & string)[]];
export const pieceOf = (part: Part, key: string) => PIECES.find((p) => p.part === part && p.key === key);
export const piecesOf = (part: Part) => PIECES.filter((p) => p.part === part);

/** What the shop calls it. "Shield" alone could be an emblem too. */
export const itemName = (p: Pick<Piece, "part" | "name" | "full">) => p.full ?? `${p.name} ${PARTS[p.part].one.toLowerCase()}`;

export const isFree = (p: Piece) => p.price === undefined && p.rank === undefined && !p.trophy && p.booster === undefined;
/** What the shop's table holds: everything with a price, and the trophies, which are there to be given and are never for sale. */
export const STOCKED = PIECES.filter((p) => p.price !== undefined || p.trophy);
/** Given out by staff, never sold. */
export const TROPHIES = PIECES.filter((p) => p.trophy);
export const piecesAtRank = (order: number) => PIECES.filter((p) => p.rank === order);
/** What a booster has on loan. Nobody owns these, so they are never in the stock table or an inventory. */
export const piecesLent = (tier: number) => PIECES.filter((p) => p.booster !== undefined && p.booster <= tier);

/** Whether somebody may wear a piece: it is free, their character's rank brings it, or they own it. What a booster has on loan counts as owned. */
export const mayWear = (p: Piece, owned: ReadonlySet<string>, rankOrder: number) => isFree(p) || owned.has(p.sku) || (p.rank !== undefined && rankOrder >= p.rank);
