/** The rules of the maps. Safe in the browser. */
export const DAY = 24 * 60 * 60_000;
export const ATLAS = { /** Nobody has seen them there for this long. */ staleDays: 7, threadDays: 14, eventDays: 7, /** How far ahead the first team has to be to hold a place. */ lead: 1.5, trustedPosts: 20, openPins: 5, mostPins: 40, incidentDays: [1, 3, 7, 14, 30] } as const;

export const MODES = ["UNKNOWN", "HOME", "CURRENT", "IN_TRANSIT"] as const;
export type Mode = (typeof MODES)[number];

export const LAYERS = { people: "People", happening: "Happening now", control: "Who holds what", pins: "Addresses", streets: "Who runs the streets" } as const;
export type LayerKey = keyof typeof LAYERS;
export const LAYERS_ON: Record<LayerKey, boolean> = { people: true, happening: true, control: true, pins: false, streets: false };

export const HAPPENINGS = {
  THREAD: { name: "Scene", color: "#5aa9ff" },
  BOSS: { name: "Fight", color: "#ff4d4d" },
  EVENT: { name: "History", color: "#ffb347" },
  CRISIS: { name: "Crisis", color: "#ff7a1a" },
  CUSTOM: { name: "Notice", color: "#b98bff" },
} as const;
export type HappeningKind = keyof typeof HAPPENINGS;

/** Nobody’s in particular, or too close to call. Everything else in that column is a team’s slug. */
export const INDEPENDENT = "INDEPENDENT";
export const DISPUTED = "DISPUTED";
export const LONER = { slug: INDEPENDENT, name: "Nobody’s team", color: "#9aa4b2" };

/** Who holds a place, from how many of each team are there. The first has to have half as many again as the second. */
export function whoHolds(counts: ReadonlyMap<string, number>): string | null {
  const [first, second] = [...counts].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!first) return null;
  return !second || first[1] >= second[1] * ATLAS.lead ? first[0] : DISPUTED;
}

export const isStale = (mode: string, movedAt: Date | string | number, now = Date.now()) => mode === "CURRENT" && now - new Date(movedAt).getTime() > ATLAS.staleDays * DAY;
export const daysSince = (movedAt: Date | string | number, now = Date.now()) => Math.max(0, Math.floor((now - new Date(movedAt).getTime()) / DAY));
/** "today", "yesterday", "9 days ago" */
export const agoInDays = (movedAt: Date | string | number, now = Date.now()) => {
  const days = daysSince(movedAt, now);
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
};

export type Whereabouts = { mode: Mode; /** With its city: "The Narrows, Gotham City". */ place: string | null; /** The place starts with an address: "GCPD Headquarters, Midtown, Gotham City". */ address?: boolean; to: string | null; movedAt: string };
/** One line about where somebody is, as everybody’s map says it. */
export function whereLine(w: Whereabouts, now = Date.now()) {
  if (w.mode === "IN_TRANSIT" && w.to) return w.place ? `On the way from ${w.place} to ${w.to}` : `On the way to ${w.to}`;
  if (!w.place || w.mode === "UNKNOWN") return "Off the grid";
  if (w.mode === "HOME") return `At home ${w.address ? "at" : "in"} ${w.place}`;
  const where = `${w.address ? "at" : "in"} ${w.place}`;
  return isStale(w.mode, w.movedAt, now) ? `Last seen ${where}, ${agoInDays(w.movedAt, now)}` : where[0].toUpperCase() + where.slice(1);
}
