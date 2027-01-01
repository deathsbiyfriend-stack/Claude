import type { TurnEvent } from "./combat-engine";
import type { Mended, SupportLog } from "./mending";
import { listOf } from "./nemesis/words";
import { STATUS } from "./powers";

/** How healing is spoken of, the same way in every fight and on Discord. Safe in the browser. */
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** What shut a move down, at the start of a sentence. */
export const stoppedBy = (s: SupportLog) => `${upper(s.stopped ?? "")} shuts it down.`;
const long = (n: number, one = "turn") => `${n} ${n === 1 ? one : `${one}s`}`;

/** Who did what for whom, in one line. */
export function supportHeadline(actor: string, move: string, s: SupportLog): string {
  if (s.stopped) return `${actor} reaches for ${move}, and nothing comes`;
  if (s.haven) return `${actor} opens ${move}`;
  if (s.guard) return `${actor} watches over ${s.guard.name}`;
  const names = s.on.map((m) => (m.target.name === actor ? "themselves" : m.target.name));
  if (s.kind === "revive") return `${actor} brings ${listOf(names)} back with ${move}`;
  if (s.reach === "self" || names.join() === "themselves") return `${actor} uses ${move}`;
  return `${actor} uses ${move} on ${s.reach === "all" ? "everybody on their side" : listOf(names.sort((a, b) => Number(a === "themselves") - Number(b === "themselves")))}`;
}

/** What it did for one of them besides the HP. */
export function mendedLines(m: Mended): string[] {
  return [
    ...m.gave.map((g) => {
      if (g.status === "shielded") return `A shield that takes ${g.amount} damage, for ${long(g.turns)}`;
      if (g.status === "regenerating") return `${g.amount} HP at the start of each turn, for ${long(g.turns)}`;
      if (g.status === "absorbing") return `Up to ${g.amount} HP back from the next hit, within ${long(g.turns)}`;
      return `${STATUS[g.status].label} for ${long(g.turns)}`;
    }),
    ...(m.removed.length > 0 ? [`No longer ${listOf(m.removed.map((key) => STATUS[key].label.toLowerCase()))}`] : []),
  ];
}

/** The whole move in a sentence or two, for a list or a message. */
export function supportLine(actor: string, move: string, s: SupportLog): string {
  const head = `${supportHeadline(actor, move, s)}.`;
  if (s.stopped) return `${head} ${stoppedBy(s)}`;
  if (s.haven) return `${head} Everybody on their side gets ${s.haven.heal} HP back at the start of each of the next ${long(s.haven.turns, "round")}.`;
  if (s.guard) return `${head} They take the next hit, and ${s.guard.less} off it, for ${long(s.guard.turns)}.`;
  const got = (m: Mended) => [m.healed > 0 && `+${m.healed} HP`, ...mendedLines(m).map(lower)].filter(Boolean).join(", ") || "nothing changes";
  return [head, ...s.on.map((m) => (s.on.length > 1 ? `${m.target.name}: ${got(m)}.` : `${upper(got(m))}.`))].join(" ");
}

/** HP that came back, or something that stopped it, between two moves. */
export function mendingEvent(e: Extract<TurnEvent, { type: "regrow" | "unfocused" }>): string {
  return e.type === "regrow" ? `${e.who} gets ${e.healed} HP back.` : `That breaks ${e.who}’s concentration, and what they were keeping up is gone.`;
}
export const havenLine = (e: { name: string; healed: { name: string; healed: number }[]; over: boolean }) =>
  `${e.name}${e.healed.length > 0 ? ` gives HP back: ${listOf(e.healed.map((h) => `${h.name} ${h.healed}`))}.` : " has nobody to heal this round."}${e.over ? " Then it closes." : ""}`;
