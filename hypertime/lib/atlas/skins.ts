import type { Tone } from "./drawing";

/** The looks a map can have. What is drawn never changes, only how. */
export const SKINS = {
  modern: { name: "Modern", about: "Clean and cool" },
  vintage: { name: "Vintage", about: "Ink on old paper" },
  noir: { name: "Noir", about: "Black, white and rain" },
  holographic: { name: "Holographic", about: "Blue light on glass" },
  comic: { name: "Comic", about: "Dots, ink and primary colours" },
  satellite: { name: "Satellite", about: "As seen from very high up" },
} as const;
export type Skin = keyof typeof SKINS;
export const SKIN_KEYS = Object.keys(SKINS) as [Skin, ...Skin[]];
export const isSkin = (value: unknown): value is Skin => typeof value === "string" && Object.hasOwn(SKINS, value);

export type Palette = Record<Tone, string>;

const MODERN: Palette = {
  land: "#66747f", mainland: "#47535f", high: "#7f8b96", snow: "#dfe8ef", sand: "#a59c84", rock: "#7c848e", wood: "#4b6f60", park: "#54806a", water: "#2d4861", deep: "#243a50", shelf: "#33536f",
  urban: "#56626f", street: "#3a4551", avenue: "#aeb9c4", building: "#76838f", bridge: "#c3cdd7", tunnel: "#8799ab", path: "#bfb394", hull: "#93a1b1", panel: "#2f609a", deck: "#d3dce5", ice: "#c3dbea", crystal: "#9dc8e5",
  glow: "#74d4ff", fire: "#ff8b3d", gold: "#e6bd55", night: "#151d28", ink: "#1a232e", faint: "#d3dde7", marble: "#e9e5db", coral: "#d98b92", dome: "#82d5e5", white: "#ffffff", red: "#e24a43", void: "#0b1119",
};
/** What gives each world its own light. Everything else comes from the list above. */
const OF_WORLDS: Record<string, Partial<Palette>> = {
  earth: { land: "#71818a", sand: "#b7ab8b", wood: "#4f7a66", high: "#8d99a3", faint: "#a9c0d4" },
  gotham: { water: "#22354a", deep: "#1b2b3d", shelf: "#2a425b", mainland: "#39434f", urban: "#4b5663", street: "#2e3843", building: "#6a7683", wood: "#3f5f50", park: "#47705a", avenue: "#c9b98a" },
  metropolis: { water: "#3d7ca6", deep: "#34709b", shelf: "#5a9cc4", mainland: "#a7b4bc", urban: "#c5cfd6", street: "#99a7b2", avenue: "#f4f7f9", building: "#dde5ea", bridge: "#f4f7f9", park: "#7fb183", wood: "#7fa47f", ink: "#3b4d5d", faint: "#26435c", tunnel: "#dbe9f3", deck: "#b9a98b" },
  themyscira: { water: "#2c8cab", deep: "#237b9b", shelf: "#58b5c6", land: "#93b071", sand: "#ead9ab", high: "#a9ad85", rock: "#9c8f7c", wood: "#5f8d55", park: "#7fa763", ink: "#54503c", faint: "#3d4a35", path: "#e6d6ab", building: "#f2e8d0", street: "#c9b98c", urban: "#d9c99c", deck: "#9a7a52" },
  atlantis: { void: "#031019", deep: "#0a3344", shelf: "#10536a", water: "#062534", rock: "#1f6570", high: "#2c7d87", urban: "#17687a", street: "#0c4554", avenue: "#8fe5e0", building: "#37a0aa", wood: "#2b8f72", park: "#1e7869", glow: "#8dfaf0", night: "#03141f", ink: "#04222e", faint: "#a4dfe2", marble: "#dff3ec", gold: "#ead078", white: "#eafffd" },
  oa: { void: "#04110c", deep: "#0c3a2b", shelf: "#1d6a4b", wood: "#2f8254", coral: "#96507a", sand: "#bda258", land: "#4b9c7f", high: "#7fae86", rock: "#6b8f74", urban: "#1a4f39", street: "#0f3526", avenue: "#46b57c", building: "#3a8c63", crystal: "#a6ffd0", glow: "#5dffa0", ink: "#06231a", faint: "#a9e8c4", bridge: "#8fdcae" },
  apokolips: { void: "#0a0405", urban: "#2f1a19", street: "#170c0c", avenue: "#6a2a1e", building: "#55302b", rock: "#41291f", night: "#16090b", fire: "#ff6b1f", red: "#e3252c", gold: "#ffc04a", tunnel: "#a493d6", ink: "#0d0506", faint: "#e6a98c", white: "#ffe9d6" },
  "new-genesis": { water: "#3f93c4", deep: "#3585b6", shelf: "#73bcdf", land: "#8dba72", wood: "#62985a", high: "#b5b39a", snow: "#f5f7f4", sand: "#dfc688", rock: "#a98f67", marble: "#f8efd8", gold: "#eebd45", building: "#f7e6b2", street: "#d2b56c", urban: "#f0dfae", avenue: "#fff7e0", park: "#8fce7c", ink: "#4b5a3c", faint: "#35502f", crystal: "#d9d0f5", night: "#33402c" },
  watchtower: { void: "#060a15", hull: "#8c9db3", deck: "#e1e9f1", panel: "#2b63b4", gold: "#e9bd4e", water: "#2c6cab", land: "#5f9d71", shelf: "#6db7f2", urban: "#e1e9f1", street: "#c3cfdb", building: "#eef3f8", park: "#6fb57f", wood: "#4f9660", ink: "#4b5c70", faint: "#dcecfb", glow: "#67c8ff" },
  fortress: { ice: "#cfe5f2", snow: "#e9f3f9", crystal: "#93c8e8", deck: "#f3f9fd", water: "#3b7299", deep: "#4c83a8", shelf: "#8fc1dc", rock: "#9db8c9", high: "#b6d0e0", ink: "#4d7490", faint: "#2f5a78", glow: "#4db2ff", gold: "#ffc54a", hull: "#7d92a6", street: "#dbeaf4", urban: "#f3f9fd", building: "#d3e6f2" },
};

const VINTAGE: Palette = {
  land: "#ecdcb4", mainland: "#e6d6ad", high: "#d6c08e", snow: "#f7edd2", sand: "#f0dfb3", rock: "#c5ac7b", wood: "#c6b983", park: "#cdc48f", water: "#c6b483", deep: "#baa777", shelf: "#d6c698",
  urban: "#f1e3bf", street: "#b89c6a", avenue: "#8a5a34", building: "#d8bd8a", bridge: "#8a5a34", tunnel: "#9a7247", path: "#a67a4a", hull: "#a98d5f", panel: "#8d7a56", deck: "#efe1bd", ice: "#f2e8cd", crystal: "#e0d2a6",
  glow: "#a8572f", fire: "#b5431f", gold: "#b07f2c", night: "#7a5c38", ink: "#4a321c", faint: "#6b4a2a", marble: "#faf1da", coral: "#cf9a78", dome: "#a8905f", white: "#fff8e6", red: "#9c2f1e", void: "#bda876",
};
const NOIR: Palette = {
  land: "#3a3a3a", mainland: "#242424", high: "#565656", snow: "#f2f2f2", sand: "#6d6d6d", rock: "#4a4a4a", wood: "#2f2f2f", park: "#333333", water: "#0b0b0b", deep: "#060606", shelf: "#1b1b1b",
  urban: "#1a1a1a", street: "#5c5c5c", avenue: "#f5f5f5", building: "#3d3d3d", bridge: "#ffffff", tunnel: "#a0a0a0", path: "#d5d5d5", hull: "#9a9a9a", panel: "#2b2b2b", deck: "#cfcfcf", ice: "#c6c6c6", crystal: "#e2e2e2",
  glow: "#ffffff", fire: "#ffffff", gold: "#f0f0f0", night: "#000000", ink: "#e6e6e6", faint: "#bdbdbd", marble: "#f4f4f4", coral: "#8c8c8c", dome: "#dadada", white: "#ffffff", red: "#ffffff", void: "#000000",
};
const HOLO: Palette = {
  land: "#0c3a5c", mainland: "#082a47", high: "#12507a", snow: "#1d6f9f", sand: "#0f456b", rock: "#115074", wood: "#0b4a5f", park: "#0c5566", water: "#05182e", deep: "#041327", shelf: "#0a3352",
  urban: "#0a3554", street: "#1a7ba8", avenue: "#58e1ff", building: "#11638c", bridge: "#8cf0ff", tunnel: "#3fb5dd", path: "#3fc3e6", hull: "#2aa0cc", panel: "#0d4f86", deck: "#0c4468", ice: "#0d4468", crystal: "#1c86b8",
  glow: "#7df3ff", fire: "#ffb36b", gold: "#b9f6ff", night: "#030e1d", ink: "#3fd2f5", faint: "#8fe9ff", marble: "#1a7ba8", coral: "#2aa0cc", dome: "#7df3ff", white: "#dcfbff", red: "#ff7d8c", void: "#020a17",
};
const COMIC: Palette = {
  land: "#a5d65a", mainland: "#8fc34f", high: "#f2a33c", snow: "#ffffff", sand: "#ffe08a", rock: "#c98b4f", wood: "#3fae54", park: "#4fc163", water: "#2f8be0", deep: "#1f74cb", shelf: "#63b5f5",
  urban: "#ffe9b0", street: "#ffffff", avenue: "#ffffff", building: "#ff9f5a", bridge: "#f4564a", tunnel: "#ffffff", path: "#ffffff", hull: "#9fb6cc", panel: "#2f5fd0", deck: "#fdf3d4", ice: "#d5f0ff", crystal: "#8fd8ff",
  glow: "#fff04a", fire: "#ff5a2a", gold: "#ffcf2e", night: "#2b2352", ink: "#15131c", faint: "#15131c", marble: "#fffaf0", coral: "#ff7fa5", dome: "#7fe3ff", white: "#ffffff", red: "#ef2f3c", void: "#2a2160",
};
const SATELLITE: Palette = {
  land: "#5b6b42", mainland: "#55623f", high: "#8a7f62", snow: "#f3f6f8", sand: "#c6ad7e", rock: "#7d7160", wood: "#3a5433", park: "#47663a", water: "#163a57", deep: "#0d2940", shelf: "#22587a",
  urban: "#85847b", street: "#5d5c55", avenue: "#b9b6aa", building: "#a4a298", bridge: "#cfccc0", tunnel: "#6e8290", path: "#b9a67f", hull: "#9aa3ad", panel: "#23406e", deck: "#c9ced2", ice: "#dce8ef", crystal: "#b5d3e2",
  glow: "#a8ecff", fire: "#ff7a2a", gold: "#dcb65a", night: "#10141a", ink: "#20261c", faint: "#f3f5ee", marble: "#ece7da", coral: "#b56f6f", dome: "#8ccbd6", white: "#ffffff", red: "#c93f35", void: "#04070c",
};
/** Each look, and how much of a world's own light still comes through it. */
const LOOKS: Record<Exclude<Skin, "modern">, { palette: Palette; through: number }> = {
  vintage: { palette: VINTAGE, through: 0.13 },
  noir: { palette: NOIR, through: 0 },
  holographic: { palette: HOLO, through: 0.1 },
  comic: { palette: COMIC, through: 0.2 },
  satellite: { palette: SATELLITE, through: 0.35 },
};
/** What belongs to a world so much that a look only tints it. Apokolips has no green fields in any of them. */
const DARK_WORLDS = new Set(["apokolips", "atlantis", "oa"]);

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function mix(a: string, b: string, t: number) {
  const [x, y] = [parts(a), parts(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
export const light = (hex: string) => {
  const [r, g, b] = parts(hex);
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
};

export function paletteOf(world: string, skin: Skin): Palette {
  const own: Palette = { ...MODERN, ...OF_WORLDS[world] };
  if (skin === "modern") return own;
  const { palette, through } = LOOKS[skin];
  const share = skin === "comic" || skin === "satellite" ? (DARK_WORLDS.has(world) ? 0.72 : through) : through;
  return share === 0 ? palette : (Object.fromEntries((Object.keys(palette) as Tone[]).map((tone) => [tone, mix(palette[tone], own[tone], share)])) as Palette);
}
