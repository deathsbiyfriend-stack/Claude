import type { BossOutcome } from "../../generated/prisma/enums";
import type { TurnEvent } from "../combat-engine";
import type { BossEvent, BossLog, How, Outcome } from "./engine";
import { havenLine, supportHeadline } from "../support-words";
import { TIERS, type TierKey } from "./file";

/** How a fight is spoken of, the same way everywhere. Safe in the browser. */
export const listOf = (names: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const COUNT = ["no", "one", "two", "three", "four", "five"];
export const countOf = (n: number, one: string) => `${COUNT[n] ?? n} ${n === 1 ? one : one.endsWith("o") ? `${one}es` : `${one}s`}`;
export const elite = (tier: TierKey) => (tier === "ELITE" ? "an Elite" : "a Boss");
export const threat = (tier: TierKey) => `${TIERS[tier].label} threat`;

/** One line for lists, and a headline for the result. */
export function endWords(outcome: BossOutcome, how: How | string | null, name: string): { title: string; line: string; tone: "won" | "stood" | "fled" | "off" } {
  if (outcome === "HEROES") {
    const [title, line] =
      how === "goals"
        ? [`${name}’s plan is stopped`, "Every objective was done."]
        : how === "holdout"
          ? [`${name} is held off`, "They held out long enough."]
          : how === "spot"
            ? [`${name} is broken`, "Their weak point gave way."]
            : how === "riddle"
              ? [`${name}’s riddle is solved`, "Somebody knew the answer."]
              : [`${name} is brought down`, "They ran out of strength."];
    return { title, line, tone: "won" };
  }
  if (outcome === "NEMESIS") return { title: how === "outlasted" ? `${name} outlasts them all` : how === "abandoned" ? `${name} is the only one left` : `${name} stands over them all`, line: how === "outlasted" ? "Twenty rounds, and nobody could stop them." : how === "abandoned" ? "Everybody else has gone." : "Nobody else is left standing.", tone: "stood" };
  if (outcome === "RETREAT") return { title: `${name} slips away`, line: "They got out while they could.", tone: "fled" };
  if (outcome === "DRAW") return { title: `${name} is gone`, line: "They did not come back for two turns.", tone: "fled" };
  return { title: "Called off", line: "There is no winner.", tone: "off" };
}

/** What the Time Stream says about it. */
export function eventWords(f: { outcome: BossOutcome; how: string | null; name: string; tier: TierKey; heroes: string[]; best: string | null; rounds: number; arena: string | null }) {
  const { title } = endWords(f.outcome, f.how, f.name);
  const heroes = listOf(f.heroes);
  const where = f.arena ? ` in ${/^the /i.test(f.arena) ? f.arena.replace(/^The /, "the ") : f.arena}` : "";
  const start = `${heroes} stood against ${f.name}, ${elite(f.tier)}, for ${many(f.rounds, "round")}${where}.`;
  const end =
    f.outcome === "HEROES"
      ? { goals: "They took the plan apart piece by piece, and there was nothing left to fight for.", holdout: "Nobody could finish it, and that turned out to be enough.", spot: "They found where it hurt, and they did not let go.", riddle: "In the end it took one right answer." }[f.how ?? ""] ?? "It ended the hard way."
      : f.outcome === "NEMESIS"
        ? f.how === "outlasted"
          ? "It was not enough. When they had nothing left, their enemy was still there."
          : "It was not enough."
        : `Then ${f.name} was gone, and nobody can say for sure who had the better of it.`;
  return { title: title.slice(0, 120), description: `${start} ${end}${f.outcome === "HEROES" && f.best ? ` ${f.best} did the most to stop them.` : ""}` };
}

export const READINGS = {
  hopeless: { label: "Out of reach", about: "However it was tried, the heroes went down." },
  long: { label: "Long odds", about: "They can do it, if they use every way there is." },
  even: { label: "Could go either way", about: "This one is close." },
  good: { label: "In the heroes’ favour", about: "They should manage it, and it will cost them." },
  easy: { label: "One-sided", about: "It is hardly a fight. A higher tier or a better plan would help." },
} as const;
export type ReadingKey = keyof typeof READINGS;

/** A line for whatever happens in a boss fight without being somebody's move. The big ones have a picture of their own on the site. */
export function bossEvent(e: Exclude<BossEvent, TurnEvent>, nemesis: string): string | null {
  switch (e.type) {
    case "side":
      return null;
    case "phase":
      return `${nemesis}: ${e.name}.`;
    case "telegraph":
      return `${e.ability} is coming.`;
    case "broken":
      return e.by === nemesis ? `${e.ability} is broken off.` : `${e.by} breaks ${e.ability} before it lands.`;
    case "dropped":
      return `${nemesis} lets ${e.ability} go.`;
    case "goal":
      return `Done: ${e.name}.`;
    case "spot":
      return `That found the weak point: ${e.name}.`;
    case "covered":
      return `${e.by} takes it for ${e.who}.`;
    case "down":
      return `${e.who} is down.`;
    case "missed":
      return `${e.who} did not answer in time, and guards.`;
    case "left":
      return e.silent ? `Nobody has heard from ${e.who} for two turns. The others go on without them.` : `${e.who} falls back.`;
    case "joined":
      return `${e.who} joins the fight.`;
    case "rage":
      return `${nemesis} is past their breaking point.`;
    case "arena":
      return e.text;
    case "clue":
      return `A clue: ${e.text}`;
    case "haven":
      return havenLine(e);
  }
}
/** What a post in a boss fight is about, in a few words. */
export function bossHeadline(log: BossLog): string {
  const { actor, move, hits, on } = log;
  const target = hits[0]?.target.name;
  switch (log.action) {
    case "start":
      return `The fight against ${actor.name} begins`;
    case "end":
    case "retreat":
      return log.action === "retreat" ? `${actor.name} slips away` : "The fight is over";
    case "strike":
      return `${actor.name} strikes ${target}`;
    case "ability":
      return log.support ? supportHeadline(actor.name, move, log.support) : `${actor.name} uses ${move} on ${target}`;
    case "release":
      return `${actor.name} lets ${move} go`;
    case "telegraph":
      return `${actor.name} is getting ready for ${move}`;
    case "defend":
      return `${actor.name} takes a guard`;
    case "prepare":
      return `${actor.name} prepares`;
    case "step":
      return `${actor.name} changes: ${move}`;
    case "item":
      return on && on.characterId !== actor.characterId ? `${actor.name} uses a ${move} on ${on.name}` : `${actor.name} uses a ${move}`;
    case "work":
      return `${actor.name} works on it: ${move}`;
    case "cover":
      return `${actor.name} covers ${on?.name}`;
    case "help":
      return `${actor.name} helps ${on?.name} up`;
    case "answer":
      return `${actor.name} answers the riddle`;
    case "leave":
      return `${actor.name} leaves the fight`;
  }
}
/** The same outcome, as the site keeps it. */
export const outcomeOf = (o: Outcome): BossOutcome => (o.winner === "HEROES" ? "HEROES" : o.winner === "NEMESIS" ? "NEMESIS" : o.how === "retreat" ? "RETREAT" : o.how === "called" ? "CANCELLED" : "DRAW");

/** What a trophy on somebody's wall says. */
export const TROPHY_LINE: Record<"SLAYER" | "CHAMPION" | "LORD", (name: string) => { title: string; line: string }> = {
  SLAYER: (name) => ({ title: name, line: "Helped stop them" }),
  CHAMPION: (name) => ({ title: name, line: "Did the most to stop them" }),
  LORD: (name) => ({ title: name, line: "Won, as their Nemesis" }),
};
