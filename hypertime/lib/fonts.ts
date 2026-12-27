/**
 * The fonts people can write in: in a post with [font=…], and for everything a character says in the card studio.
 * One without a price is free. Prices here are where an item starts: the shop's own table decides, and admins can change that.
 */
type Entry = {
  name: string;
  about: string;
  css: string;
  /** Some fonts are drawn small or large for their size. This evens them out next to the others. */
  scale?: number;
  /** It has a real bold. The others are only made thicker when somebody asks for bold, and never in a heading. */
  bold?: true;
  price?: number;
};

const LIST = {
  book: { name: "Storybook", about: "What posts are written in to begin with.", css: '"Literata Variable", Georgia, serif', bold: true },
  clean: { name: "Clean", about: "The rest of the forum uses this one.", css: '"Archivo Variable", system-ui, sans-serif', bold: true },
  hand: { name: "Handwritten", about: "Neat, for notes and diaries.", css: '"Patrick Hand", cursive', scale: 1.12 },
  bubble: { name: "Speech bubble", about: "How people talk in a panel.", css: '"Comic Neue", cursive', scale: 1.05, bold: true },
  splash: { name: "Splash page", about: "For sound effects and big entrances.", css: "Bangers, sans-serif", scale: 1.12 },
  typewriter: { name: "Typewriter", about: "Case files and front pages.", css: '"Special Elite", monospace' },
  terminal: { name: "Terminal", about: "Green text, dark room.", css: "VT323, monospace", scale: 1.25 },
  marker: { name: "Marker", about: "On a wall, in a hurry.", css: '"Permanent Marker", cursive', scale: 0.98 },
  monument: { name: "Monument", about: "Cut into stone.", css: "Cinzel, serif", bold: true, scale: 0.98 },
  future: { name: "Future", about: "A thousand years from now.", css: "Orbitron, sans-serif", bold: true, scale: 0.92 },
  gothic: { name: "Gothic", about: "Rooftops, gargoyles, rain.", css: '"Pirata One", serif', scale: 1.18 },
  horror: { name: "Horror", about: "Leave the light on.", css: "Creepster, sans-serif", scale: 1.12 },
  pixel: { name: "Pixel", about: "Eight bits of it.", css: "Silkscreen, monospace", scale: 0.88, bold: true },

  note: { name: "Quick note", about: "Left on the fridge, or on a batarang.", css: "Caveat, cursive", scale: 1.3, bold: true, price: 60 },
  letter: { name: "Old letter", about: "Ink, paper and bad news.", css: '"Homemade Apple", cursive', scale: 0.92, price: 60 },
  scratch: { name: "Scratched", about: "Somebody has a riddle for you.", css: '"Rock Salt", cursive', scale: 0.84, price: 80 },
  folio: { name: "First edition", about: "Printed four hundred years ago.", css: '"IM Fell English", serif', scale: 1.05, price: 80 },
  romance: { name: "Love letter", about: "Sealed with something.", css: '"Dancing Script", cursive', scale: 1.15, bold: true, price: 80 },
  western: { name: "Wanted poster", about: "Dead or alive.", css: "Rye, serif", scale: 0.95, price: 100 },
  stencil: { name: "Task force", about: "Painted on a crate nobody should open.", css: '"Black Ops One", sans-serif', scale: 0.98, price: 100 },
  arcade: { name: "Arcade", about: "Insert coin.", css: '"Press Start 2P", monospace', scale: 0.72, price: 100 },
  speedway: { name: "Speedway", about: "Wide, low and very fast.", css: "Audiowide, sans-serif", scale: 0.95, price: 100 },
  swanky: { name: "Silver age", about: "Martinis, jet packs, monsters.", css: '"Fontdiner Swanky", cursive', scale: 0.92, price: 100 },
  carnival: { name: "Carnival", about: "Step right up. Everybody wins a prize.", css: '"Jolly Lodger", serif', scale: 1.35, price: 120 },
  tide: { name: "High tide", about: "Drifts a little, like everything down there.", css: '"Trade Winds", cursive', scale: 0.95, price: 120 },
  deco: { name: "Gotham deco", about: "Gold doors and a string quartet.", css: "Limelight, serif", price: 120 },
  royal: { name: "Royal court", about: "Your presence is requested.", css: '"Great Vibes", cursive', scale: 1.25, price: 120 },
  grimoire: { name: "Grimoire", about: "Do not read it aloud.", css: "UnifrakturCook, serif", scale: 1.1, price: 120 },
  olympus: { name: "Olympus", about: "The gods are not subtle.", css: '"Caesar Dressing", serif', scale: 1.1, price: 150 },
  spellbook: { name: "Spellbook", about: "Copied out by candlelight.", css: '"Uncial Antiqua", serif', scale: 1.02, price: 150 },
  mainman: { name: "Main man", about: "Loud, and proud of it.", css: '"Metal Mania", sans-serif', scale: 1.12, price: 150 },
  island: { name: "Paradise island", about: "Capitals with something to say.", css: '"Cinzel Decorative", serif', bold: true, scale: 0.95, price: 150 },
  blood: { name: "Blood moon", about: "It is still dripping.", css: "Nosifer, sans-serif", scale: 0.78, price: 180 },
  neon: { name: "Neon sign", about: "Open all night. Best kept big.", css: "Monoton, sans-serif", scale: 0.95, price: 180 },
  corrupted: { name: "Corrupted", about: "The signal is breaking up.", css: '"Rubik Glitch", sans-serif', scale: 0.96, price: 200 },
  paint: { name: "Wet paint", about: "They cannot have gone far.", css: '"Rubik Wet Paint", sans-serif', scale: 0.96, price: 200 },
  speedforce: { name: "Speed force", about: "Read it before it is gone.", css: '"Faster One", sans-serif', scale: 0.98, price: 200 },
} as const satisfies Record<string, Entry>;

export type FontKey = keyof typeof LIST;
export type Font = Entry & { key: FontKey; sku: string };
export const FONT_KEYS = Object.keys(LIST) as [FontKey, ...FontKey[]];
export const fontSku = (key: string) => `font-${key}`;
export const FONTS: Font[] = FONT_KEYS.map((key) => ({ ...LIST[key], key, sku: fontSku(key) }));
export const fontOf = (key: string | null | undefined) => FONTS.find((f) => f.key === key);
export const PAID_FONTS = FONTS.filter((f) => f.price !== undefined);

/** What the shop calls it. "Neon sign" alone could be anything. */
export const fontItem = (f: Pick<Font, "name">) => `${f.name} font`;
export const mayUse = (f: Font, owned: ReadonlySet<string>) => f.price === undefined || owned.has(f.sku);

const USED = /\[font=([a-z]{2,20})\]/gi;
/** Every font a piece of writing asks for. */
export const fontsIn = (text: string): Font[] => {
  const keys = new Set([...text.matchAll(USED)].map((m) => m[1].toLowerCase()));
  return FONTS.filter((f) => keys.has(f.key));
};
