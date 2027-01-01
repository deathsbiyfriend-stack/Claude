import type { TurnEvent } from "../combat-engine";
import { havenLine, supportHeadline } from "../support-words";
import type { How, Outcome, SideKey, SkirmishEvent, SkirmishLog } from "./engine";
import { SKIRMISH } from "./rules";

/** What skirmishes say, in the thread, on the pages and in the news. Safe in the browser. */
export type Names = Record<SideKey, string>;
export type Ending = "A" | "B" | "DRAW" | "CANCELLED";

export const versus = (names: Names) => `${names.A} vs ${names.B}`;
/** How long a side has for a move, in words. */
export const clockWords = (hours: number | null) => (hours === null ? "No clock" : hours < 24 ? `${hours} hours a move` : hours === 24 ? "One day a move" : `${hours / 24} days a move`);
export const sizeWords = (a: number, b: number) => `${a} against ${b}`;

const HOW: Record<How, string> = {
  downed: "Nobody on the other side is left standing.",
  rounds: "The rounds are over, and they have more HP left.",
  silence: "Both sides let the clock run out, so nobody has won it.",
  called: "It was called off, so there is no winner.",
};
/** How one ended, as a headline and a sentence. */
export function endWords(outcome: Ending, how: string | null, names: Names): { title: string; line: string } {
  if (outcome === "CANCELLED") return { title: "Called off", line: HOW.called };
  if (outcome === "DRAW") return { title: "A draw", line: how === "rounds" ? "The rounds are over, and both sides have as much HP left." : how === "downed" ? "Everybody went down in the same moment." : HOW.silence };
  return { title: `Victory: ${names[outcome]}`, line: HOW[(how as How) ?? "downed"] };
}
/** What a win paid, for whoever reads about it. */
export const payLine = (coins: number) => (coins > 0 ? `${coins} coins for everybody who won it.` : null);
/** What the record of a player or a character says. */
export const recordWords = (wins: number, losses: number) => `${wins} W / ${losses} L`;
export const PAY_RULE = `Everybody on the winning side gets ${SKIRMISH.coins} coins for every player who took part.`;

/** A line for whatever happens in a skirmish without being somebody's move. */
export function skirmishEvent(e: Exclude<SkirmishEvent, TurnEvent>): string {
  switch (e.type) {
    case "round":
      return `Round ${e.round} begins.`;
    case "haven":
      return havenLine(e);
    case "down":
      return `${e.who} is down.`;
    case "missed":
      return `${e.who} did not move in time, and guards.`;
    case "left":
      return e.silent ? `Nobody has heard from ${e.who} for ${SKIRMISH.misses} rounds. They are down.` : `${e.who} is out of the fight.`;
  }
}
/** What a post in a skirmish is about, in a few words. */
export function skirmishHeadline(log: SkirmishLog): string {
  const { actor, move, hits, on } = log;
  switch (log.action) {
    case "start":
      return versus(log.names);
    case "end":
      return "The fight is over";
    case "strike":
      return `${actor.name} strikes ${hits[0]?.target.name}`;
    case "ability":
      return log.support ? supportHeadline(actor.name, move, log.support) : `${actor.name} uses ${move} on ${hits.length > 1 ? `all of ${log.names[log.side === "A" ? "B" : "A"]}` : hits[0]?.target.name}`;
    case "defend":
      return `${actor.name} takes a guard`;
    case "prepare":
      return `${actor.name} prepares`;
    case "cover":
      return `${actor.name} steps in front of ${on?.name}`;
    case "item":
      return `${actor.name} uses a ${move}${on && on.characterId !== actor.characterId ? ` on ${on.name}` : ""}`;
    case "yield":
      return `${actor.name} gives up`;
  }
}
/** How it ended, for the last post of a fight. */
export const endingOf = (o: Outcome): Ending => o.winner ?? (o.how === "called" ? "CANCELLED" : "DRAW");
