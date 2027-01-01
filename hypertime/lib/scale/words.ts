import type { TurnEvent } from "../combat-engine";
import type { Spent } from "./deeds";
import type { GapLog, WayKey } from "./gap";
import { apart, LEVERAGE, SPOTLIGHT } from "./rules";

/** What a gap did to a hit, in words. For the forum and for Discord. */
const WAYS: Record<WayKey, (label: string) => string> = {
  weakness: (label) => `${label} gets through`,
  spot: (label) => `${label} gets through`,
  prepared: () => "They came prepared",
  equalizer: () => "The equalizer gets through",
  pierce: () => "It pierces the gap",
  brilliance: () => "A moment of brilliance",
  gambit: () => "The underdog’s gambit",
};
/** Good for whoever attacked, bad for them, or something they chose. */
export const gapTone = (g: GapLog) => (g.way ? "through" : g.held ? "held" : g.allOut ? "out" : g.gap > 0 ? "lost" : "more");
export function gapTitle(g: GapLog): string | null {
  if (g.way) return WAYS[g.way.how](g.way.label);
  if (g.held) return "Holding back";
  if (g.allOut) return "All out";
  if (g.by === 0) return "It does nothing";
  if (g.shallow) return "Hardly a scratch";
  return null;
}

const than = (g: GapLog) => `${apart(g.gap)} bigger`;
/** The whole of it, in a sentence or two. Null when size made no difference. */
export function gapLine(g: GapLog, from: string, to: string): string | null {
  if (g.gap === 0) return null;
  if (g.way) return `${to} is ${than(g)}, and this counts in full all the same.${g.least ? ` Nobody that size shrugs off what they cannot stand: at least ${g.least}.` : g.most ? ` One hit can take ${g.most} from somebody that size, and no more.` : ""}`;
  if (g.held) return `${from} is ${than(g)}, and holds back.${g.most ? ` That is never more than ${g.most}.` : ""}`;
  if (g.allOut) return `${from} is ${than(g)}, and does not hold back${g.broke ? ". They always said they never would" : ""}.${g.least ? ` That is never less than ${g.least}.` : ""}`;
  if (g.gap < 0) return `${from} is ${than(g)}, so it lands harder.`;
  if (g.by === 0) return `${to} is ${than(g)}. ${g.gap > 23 ? "Nothing ordinary reaches them" : "A plain hit means nothing to them"}.`;
  if (g.shallow) return `${to} is ${than(g)}. A tenth of it gets through, and whatever else it does takes no hold.`;
  return `${to} is ${than(g)}, and ${g.by === 0.5 ? "half of it gets through" : "takes it a little better"}.`;
}

/** "1 leverage spent, 3 left", with what it was for. */
export function spentLine(s: Spent): string {
  const what = [s.key && LEVERAGE[s.key].label, s.spotlight && SPOTLIGHT.label].filter(Boolean).join(" and ");
  return `${what}: ${s.points} leverage spent, ${s.left} left`;
}

type Scaled = Extract<TurnEvent, { type: "tide" | "defied" | "low" }>;
export function scaleEvent(e: Scaled): string {
  if (e.type === "tide") return `${e.who} turns the tide. Everything bad is shaken off${e.energy > 0 ? `, and ${e.energy} energy comes back` : ""}.`;
  if (e.type === "defied") return `That should have been the end of ${e.who}. They are still standing, with 1 HP.`;
  return `${e.source} brings ${e.who} low. For two turns they are ${apart(e.by)} closer to everybody smaller.`;
}
