import { mix, nudge, READABLE, contrast } from "../accent";
import { fontOf, type FontKey } from "../fonts";

/**
 * Everything that makes one phone look different from another: the case, the icons, the colours, the fonts and the
 * wallpaper it comes with. Safe in the browser. The shapes themselves are drawn in components/phone/phone.css.
 */
export type Bezel = "borderless" | "classic" | "retro" | "modern" | "comic" | "holo" | "speed" | "tide" | "gotham" | "krypton" | "guardian";
export type IconStyle = "rounded" | "flat" | "pixel" | "sketch";
export type Wall = "strands" | "bullet" | "lcd" | "mesh" | "panels" | "foil" | "streaks" | "deep" | "signal" | "crystal" | "halo";
type Palette = { bg: string; card: string; ink: string; muted: string };
type Entry = {
  name: string;
  about: string;
  /** Free without one. */
  price?: number;
  /** The lowest tier of booster it is lent to. Never on sale. */
  booster?: 1 | 2 | 3;
  bezel: Bezel;
  icons: IconStyle;
  wall: Wall;
  accent: string;
  /** The other end of the gradient, on icons and on your own messages. */
  accent2: string;
  /** Without colours of its own it follows the forum's dark and light. */
  colors?: Palette;
  font: FontKey;
  head: FontKey;
};

export const NIGHT: Palette = { bg: "#0a1231", card: "#151f4e", ink: "#eef2ff", muted: "#a9b6e3" };
export const DAY: Palette = { bg: "#eaf0fb", card: "#ffffff", ink: "#0b1437", muted: "#4a5680" };

const LIST = {
  borderless: { name: "Borderless", about: "All screen. The strands of Hypertime run across it.", bezel: "borderless", icons: "rounded", wall: "strands", accent: "#3f8cff", accent2: "#7b5cff", font: "clean", head: "clean" },
  classic: { name: "Classic", about: "A case, two buttons, and a phone that has been dropped before.", bezel: "classic", icons: "rounded", wall: "bullet", accent: "#ffc629", accent2: "#f28a1d", font: "clean", head: "clean" },
  retro: { name: "Retro", about: "Beige plastic and a green screen. The battery lasts nine days.", bezel: "retro", icons: "pixel", wall: "lcd", accent: "#7dff8a", accent2: "#37c95a", colors: { bg: "#0b1a10", card: "#13291a", ink: "#d2f9cf", muted: "#86c78c" }, font: "terminal", head: "pixel" },
  modern: { name: "Titanium", about: "Brushed metal, and nothing on it that does not have to be there.", price: 250, bezel: "modern", icons: "flat", wall: "mesh", accent: "#ff6a3d", accent2: "#ff3d77", colors: { bg: "#0c0d10", card: "#191b21", ink: "#f3f4f7", muted: "#a5abb8" }, font: "clean", head: "clean" },
  comic: { name: "Splash page", about: "Thick ink, loud dots, and a shadow that never lines up.", price: 300, bezel: "comic", icons: "sketch", wall: "panels", accent: "#e01f3d", accent2: "#1f5fe0", colors: { bg: "#fff3d2", card: "#fffdf5", ink: "#16130d", muted: "#5d5546" }, font: "bubble", head: "splash" },
  holo: { name: "Hologram", about: "Made of light. It changes colour when nobody is looking.", price: 350, bezel: "holo", icons: "flat", wall: "foil", accent: "#55e6ff", accent2: "#ff7be5", colors: { bg: "#0a0f1f", card: "#151d38", ink: "#ecf7ff", muted: "#a5b9da" }, font: "clean", head: "future" },
  speed: { name: "Speed Force", about: "It has already sent the message you are about to write.", price: 450, bezel: "speed", icons: "rounded", wall: "streaks", accent: "#ffcc22", accent2: "#ff5a1f", colors: { bg: "#1b0709", card: "#2e0f13", ink: "#fff1e6", muted: "#e3aca1" }, font: "clean", head: "speedway" },
  tide: { name: "Atlantean", about: "Waterproof to eleven thousand metres. They had to be sure.", price: 450, bezel: "tide", icons: "rounded", wall: "deep", accent: "#2fe0c0", accent2: "#1c8fe0", colors: { bg: "#031b22", card: "#0a323d", ink: "#e5fbff", muted: "#93cbd4" }, font: "clean", head: "tide" },
  gotham: { name: "Gotham", about: "Matte black. If the light comes on in the sky, look up.", price: 600, bezel: "gotham", icons: "flat", wall: "signal", accent: "#e0ac3f", accent2: "#8f6a1c", colors: { bg: "#0b0b0e", card: "#19181e", ink: "#ece8df", muted: "#aba597" }, font: "book", head: "deco" },
  krypton: { name: "Krypton", about: "Grown from a single crystal, somewhere very cold.", price: 600, bezel: "krypton", icons: "rounded", wall: "crystal", accent: "#c8102e", accent2: "#1746a2", colors: { bg: "#e6effa", card: "#ffffff", ink: "#0b1b3a", muted: "#465879" }, font: "clean", head: "future" },
  guardian: { name: "Guardian", about: "Gold, with a light that travels around the edge.", booster: 3, bezel: "guardian", icons: "rounded", wall: "halo", accent: "#ffd45e", accent2: "#e08a1a", colors: { bg: "#0e1230", card: "#1b2250", ink: "#fff7df", muted: "#cfc49c" }, font: "clean", head: "monument" },
} as const satisfies Record<string, Entry>;

export type SkinKey = keyof typeof LIST;
export type Skin = Entry & { key: SkinKey; sku: string };
export const SKIN_KEYS = Object.keys(LIST) as [SkinKey, ...SkinKey[]];
export const SKINS: Skin[] = SKIN_KEYS.map((key) => ({ ...LIST[key], key, sku: `phone-${key}` }));
export const PLAIN = SKINS[0];
export const skinOf = (key: string | null | undefined) => SKINS.find((s) => s.key === key);
export const PAID_SKINS = SKINS.filter((s) => s.price !== undefined);
export const skinItem = (s: Pick<Skin, "name">) => `${s.name} phone`;

/** Free, owned, or on loan to a booster of high enough a tier. */
export const mayWear = (s: Skin, owned: ReadonlySet<string>, tier: number) => (s.booster !== undefined ? tier >= s.booster : s.price === undefined || owned.has(s.sku));
/** The skin somebody chose, or the plain one if they no longer have it. Nothing has to be taken off when a loan ends. */
export const wornSkin = (key: string | null, owned: ReadonlySet<string>, tier: number) => {
  const chosen = skinOf(key);
  return chosen && mayWear(chosen, owned, tier) ? chosen : PLAIN;
};

export const HEX = /^#[0-9a-f]{6}$/;
/** Works out every colour of the screen from a skin and an accent, so that whatever somebody picks stays readable. */
export function paint(skin: Skin, pick: string | null, dark: boolean) {
  const c = skin.colors ?? (dark ? NIGHT : DAY);
  const accent = pick && HEX.test(pick) ? pick : skin.accent;
  const accent2 = pick && HEX.test(pick) ? mix(pick, skin.accent2, 0.35) : skin.accent2;
  const raised = mix(c.card, c.ink, 0.07);
  const towards = contrast(c.bg, "#ffffff") > contrast(c.bg, "#000000") ? "#ffffff" : "#000000";
  // Words on a button, whichever end of the gradient they sit on.
  const on = ["#ffffff", "#0b0b14"].sort((a, b) => Math.min(contrast(b, accent), contrast(b, accent2)) - Math.min(contrast(a, accent), contrast(a, accent2)))[0];
  const away = on === "#ffffff" ? "#000000" : "#ffffff";
  return {
    bg: c.bg,
    card: c.card,
    raised,
    ink: c.ink,
    muted: nudge(c.muted, towards, [c.bg, c.card, raised], READABLE),
    line: mix(c.card, c.ink, 0.16),
    accent: nudge(accent, away, [on], READABLE),
    accent2: nudge(accent2, away, [on], READABLE),
    on,
    /** The accent as writing, on any surface of the phone. */
    accentInk: nudge(accent, towards, [c.bg, c.card, raised], READABLE),
    bad: nudge("#e5383b", towards, [c.bg, c.card, raised], READABLE),
    good: nudge("#2fae60", towards, [c.bg, c.card, raised], READABLE),
    font: fontOf(skin.font)!.css,
    fontScale: fontOf(skin.font)!.scale ?? 1,
    head: fontOf(skin.head)!.css,
    headScale: fontOf(skin.head)!.scale ?? 1,
    light: towards === "#000000",
  };
}
export type Paint = ReturnType<typeof paint>;
