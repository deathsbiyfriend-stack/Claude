import { contrast, mix, nudge, READABLE } from "../accent";
import { fontOf, type FontKey } from "../fonts";

/** What a story stands in front of: a dozen places, or any colour somebody likes. Safe in the browser. */
const LIST = {
  hypertime: { name: "Hypertime", from: "#2b5fd6", to: "#4a1f9e" },
  metropolis: { name: "Metropolis", from: "#c9481f", to: "#74195c" },
  gotham: { name: "Gotham", from: "#453b52", to: "#0c0b11" },
  krypton: { name: "Krypton", from: "#b7122d", to: "#2f0b45" },
  oa: { name: "Oa", from: "#0c7d38", to: "#04260f" },
  atlantis: { name: "Atlantis", from: "#08788f", to: "#04203a" },
  themyscira: { name: "Themyscira", from: "#a8560f", to: "#5c1d33" },
  tamaran: { name: "Tamaran", from: "#b3259c", to: "#3d1470" },
  apokolips: { name: "Apokolips", from: "#8e1a0c", to: "#170504" },
  dreaming: { name: "The Dreaming", from: "#3c2b86", to: "#070718" },
  speedforce: { name: "Speed Force", from: "#ffd23f", to: "#ff8a1f" },
  fortress: { name: "The Fortress", from: "#f1f8ff", to: "#a8cdf0" },
} as const;
export type GroundKey = keyof typeof LIST;
export const GROUND_KEYS = Object.keys(LIST) as [GroundKey, ...GroundKey[]];
export type Ground = { name: string; from: string; to: string; ink: string };

const INKS = ["#ffffff", "#0b0b14"];
/** The ink that can be read on both ends. A colour that leaves neither of them readable moves away from it a little. */
function inked(name: string, from: string, to: string): Ground {
  const least = (ink: string) => Math.min(contrast(ink, from), contrast(ink, to));
  const ink = least(INKS[0]) >= least(INKS[1]) ? INKS[0] : INKS[1];
  const away = ink === INKS[0] ? "#000000" : "#ffffff";
  return { name, from: nudge(from, away, [ink], READABLE), to: nudge(to, away, [ink], READABLE), ink };
}
const OWN = /^#[0-9a-f]{6}$/;
export const isGround = (key: string) => OWN.test(key) || Object.hasOwn(LIST, key);
/** Null when nobody chose one. It then follows the phone of whoever is looking. */
export function groundOf(key: string | null | undefined): Ground | null {
  if (!key) return null;
  if (Object.hasOwn(LIST, key)) {
    const { name, from, to } = LIST[key as GroundKey];
    return inked(name, from, to);
  }
  // Light colours fade to something a little deeper, and dark ones into the night.
  return OWN.test(key) ? inked("Your own", key, contrast(key, "#ffffff") < 2.2 ? mix(key, "#806040", 0.22) : mix(key, "#05050f", 0.62)) : null;
}

/** Free fonts that can still be read on a small screen at a glance. */
export const STORY_FONTS = ["clean", "splash", "bubble", "marker", "typewriter", "monument", "future", "gothic"] as const satisfies readonly FontKey[];
export const storyFont = (key: string | null | undefined) => (STORY_FONTS as readonly string[]).includes(key ?? "") ? fontOf(key)! : fontOf("clean")!;
