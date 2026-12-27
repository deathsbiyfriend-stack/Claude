/**
 * Works out a readable set of colours from whatever a player picks. Everything stays as close to their
 * choice as it can while text keeps a contrast of at least 4.5 to 1, on the dark theme and the light one.
 */
type Rgb = [number, number, number];
/** The least contrast text needs to be readable. */
export const READABLE = 4.5;
const NAVY = "#0b1437";
const WHITE = "#ffffff";
const ENOUGH = 4.6;

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
export const mix = (from: string, to: string, amount: number) => hex(rgb(from).map((v, i) => v + (rgb(to)[i] - v) * amount) as Rgb);

export function luminance(color: string) {
  const [r, g, b] = rgb(color).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
/** Moves a colour towards white or black, a little at a time, until it stands out enough from every surface. */
export function nudge(color: string, towards: string, surfaces: string[], enough: number) {
  for (let step = 0; step <= 50; step++) {
    const next = mix(color, towards, step / 50);
    if (surfaces.every((s) => contrast(next, s) >= enough)) return next;
  }
  return towards;
}

export function accentTheme(pick: string) {
  const dark = { well: mix("#070d28", pick, 0.13), background: mix("#0a1130", pick, 0.09), card: mix("#121b45", pick, 0.11), accent: mix("#1b2860", pick, 0.18) };
  const light = { well: mix("#d6e0f6", pick, 0.13), background: mix("#eef2fb", pick, 0.07), card: "#ffffff", accent: mix("#e6ecfa", pick, 0.13) };
  // Something solid, such as a button, has to show up on the dark page, and then carry text.
  const solid = nudge(pick, WHITE, [dark.background], 1.9);
  const onFill = contrast(solid, NAVY) >= contrast(solid, WHITE) ? NAVY : WHITE;
  return {
    fill: nudge(solid, onFill === NAVY ? WHITE : "#000000", [onFill], ENOUGH),
    onFill,
    dark: { ...dark, ink: nudge(pick, WHITE, Object.values(dark), ENOUGH), muted: nudge("#a9b6e3", WHITE, Object.values(dark), ENOUGH) },
    light: { ...light, ink: nudge(pick, "#000000", Object.values(light), ENOUGH), muted: nudge("#4a5680", "#000000", Object.values(light), ENOUGH) },
  };
}
