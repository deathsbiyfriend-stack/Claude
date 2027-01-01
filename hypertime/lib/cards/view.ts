import type { Loadout } from "@/components/cosmetics";
import type { StatBlock } from "../attributes";
import type { Status } from "../powers";
import { DEFAULT_DESIGN, type Design } from "./design";

/** Everything a card shows, worked out on the server. Nothing in here can change a character or a fight. */
export type CardPicture = { id: string; src: string; width: number; height: number; alt: string; blur: string; status: "PENDING" | "APPROVED" | "DENIED"; comment: string | null };
export type CardUse = "MAIN" | "FIGHT" | null;
export type CardLookView = { id: string; name: string; use: CardUse; design: Design };
export type CardView = {
  id: string;
  name: string;
  alias: string | null;
  player: string;
  /** Where to find them on Pulse. */
  handle: string | null;
  team: { name: string; slug: string; color: string } | null;
  rank: { name: string; order: number };
  scale: number;
  total: number;
  stats: StatBlock;
  /** What nothing can do to them, in a few words. Only while an immunity is in force. */
  immune: string | null;
  portraitUrl: string | null;
  loadout: Loadout;
  pictures: CardPicture[];
  design: Design;
  /** Which look this is, or null for the plain card of somebody who has not designed one. */
  look: { id: string; name: string } | null;
  /** Which tier of booster their player is. It is read from the player every time, never saved on a card. */
  booster: number;
  /** Supporting cast: one player's NPC, or one of the forum's. */
  cast: "npc" | "forum" | null;
  /** The one enemy their player leads into boss fights. */
  nemesis: boolean;
  /** Skirmishes won and lost. */
  record: { wins: number; losses: number };
};

/** How somebody in a fight is doing right now. */
export type CardLive = { hp: number; maxHp: number; energy: number; maxEnergy: number; defending: boolean; statuses: Status[] };

export const calledBy = (c: { name: string; alias: string | null }) => c.alias || c.name;
/** The name on the plate, and the smaller one under it. */
export function namesOn(view: Pick<CardView, "name" | "alias">, shows: Design["names"]): [string, string | null] {
  if (!view.alias) return [view.name, null];
  if (shows === "name") return [view.name, null];
  return [view.alias, shows === "both" ? view.name : null];
}

/** Shows off decorations to somebody who has no character yet. */
export const STAND_IN: CardView = {
  id: "stand-in", name: "Your character", alias: null, player: "you", handle: "you", team: null, rank: { name: "Rookie", order: 0 }, total: 99, scale: 10, immune: null,
  stats: { strength: 17, speed: 17, durability: 17, energy: 16, combat: 16, intelligence: 16 }, portraitUrl: "/art/portraits/hawkgirl.webp", loadout: {}, pictures: [], design: DEFAULT_DESIGN, look: null, booster: 0, cast: null, nemesis: false, record: { wins: 0, losses: 0 },
};
