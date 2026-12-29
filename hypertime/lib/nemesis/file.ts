import { ATTRIBUTES, type AttributeKey, type StatBlock } from "../attributes";
import { nameKey } from "../names";
import { DAMAGE, STATUS, type DamageType, type StatusKey, type Weakness } from "../powers";
import { RULES } from "../rules";
import { energyCost, type AbilitySpec } from "../stats";

/**
 * A threat file: how somebody fights once they are a Nemesis, and how they can be stopped. It never makes them stronger.
 * Their points, weaknesses and attacks are the ones on their sheet. Everything here also runs in the browser.
 */
export const TIERS = {
  ELITE: { label: "Elite", worth: 1, /** HP next to a duel, against this many. */ hp: 2, against: 2, heroes: 3, points: 2, phases: 2, ways: 1, rage: 6, holdout: 10 },
  BOSS: { label: "Boss", worth: 2, hp: 3, against: 3, heroes: 5, points: 3, phases: 3, ways: 2, rage: 7, holdout: 11 },
} as const;
export type TierKey = keyof typeof TIERS;
export const TIER_KEYS = Object.keys(TIERS) as [TierKey, ...TierKey[]];

export const BOSS = {
  /** One hero is a duel. */
  heroesMin: 2,
  legendary: 2,
  weakPoints: 2,
  goals: 3,
  clues: 3,
  /** Each hero past the number a tier is made for adds this many times their duel HP. */
  hpEach: 1.25,
  /** A phase can move at most this share of one attribute to another. */
  shift: 0.25,
  /** A new phase brings back this share of their energy. */
  secondWind: 0.25,
  weakPoint: 1.5,
  /** The telegraphed attack hits everybody, each of them for this much of what it would do to one. */
  wide: 0.75,
  /** Damage, as a share of their full HP, that breaks a telegraph. A hit on a weak point counts twice. */
  breaks: 0.08,
  rageHit: 1.5,
  rageGuard: 0.5,
  ragePoints: 1,
  /** Legendary moves that cost more energy than this take two points. */
  twoPoints: 20,
  /** What somebody who is helped up comes back with. */
  helpUp: 0.25,
  /** A Nemesis still standing after this many rounds has outlasted them. */
  lastRound: 20,
  /** Answers to the riddle count from here on. */
  answersFrom: 2,
  /** To hold out, this share of the heroes has to be standing. */
  holdShare: 0.5,
  /** A clue comes out this often. */
  clueEvery: 2,
} as const;

/** What a weak point may leave behind when it is hit. */
export const SPOT_STATUSES = ["exposed", "weakened", "blinded", "deafened", "restrained", "suppressed"] as const satisfies StatusKey[];
/** Rounds of work for everybody, if nobody is especially good at it. */
export const GOAL_SIZES = { 1: "Quick", 2: "Some work", 3: "Hard work", 4: "Heavy work" } as const;
/** What stopping the plan takes in all. Less, and everybody rushes it. */
export const GOALS_LEAST = 7;
export const GOALS_MOST = 10;
export const SPOT_HITS = [4, 5, 6] as const;

export type When = { on: "hp"; at: number } | { on: "round"; at: number } | { on: "goals"; at: number } | { on: "landed"; ability: string };
export type Phase = { name: string; words: string; /** Null for the first, which is where it starts. */ when: When | null; shift: { from: AttributeKey; to: AttributeKey; points: number } | null; /** Names of the attacks in use, or null for all of them. */ moves: string[] | null };
export type WeakPoint = { name: string; type: DamageType; leaves: (typeof SPOT_STATUSES)[number] | null; /** The first phase it can be hit in, from 1. */ phase: number };
export type Goal = { name: string; attribute: AttributeKey; size: 1 | 2 | 3 | 4 };
export type Way = { how: "goals" } | { how: "holdout"; round: number } | { how: "spot"; hits: 4 | 5 | 6 } | { how: "riddle"; question: string; /** One on each line. Never sent to anybody but its writer and the staff. */ answer: string; clues: string[] };
export type WayKey = Way["how"];
export type ThreatFile = {
  tier: TierKey;
  intro: string;
  defeat: string;
  arena: string | null;
  phases: Phase[];
  /** The names of their attacks, because a sheet can be written again. */
  telegraph: string | null;
  legendary: string[];
  weakPoints: WeakPoint[];
  goals: Goal[];
  /** Besides bringing them down, which always works. */
  ways: Way[];
  /** The round they reach their breaking point. */
  rage: number | null;
};

export const WAYS: Record<WayKey, { label: string; does: string }> = {
  goals: { label: "Stop the plan", does: "The heroes win once every objective is done, however well you are holding up." },
  holdout: { label: "Hold out", does: "From a round you choose, the heroes win at the end of a round if at least half of them are standing." },
  spot: { label: "Break the weak point", does: "The heroes win once they have hit your weak points often enough." },
  riddle: { label: "Solve the riddle", does: "You ask a question. The hero who writes the right answer ends it there and then." },
};

/** What a file has to be held against: whoever it is about, as their sheet stands. */
export type FileSubject = { name: string; stats: StatBlock; abilities: AbilitySpec[]; weaknesses: Weakness[] };
export type FileProblem = { at: string; message: string };
const same = (a: string, b: string) => nameKey(a) === nameKey(b);
export const attacksOf = (abilities: AbilitySpec[]) => abilities.filter((a) => a.type === "ACTIVE");
export const attackNamed = (abilities: AbilitySpec[], name: string) => attacksOf(abilities).find((a) => same(a.name, name)) ?? null;

/** What a legendary move costs in points. It costs no energy. Its cooldown counts like always. */
export const pointsFor = (ability: AbilitySpec | null) => (ability && energyCost(ability) > BOSS.twoPoints ? 2 : 1);
export const goalRounds = (goals: Goal[]) => goals.reduce((sum, g) => sum + g.size, 0);
/** The most points a phase can move out of this attribute. */
export const mostShift = (stats: StatBlock, from: AttributeKey) => Math.max(0, Math.min(Math.floor(stats[from] * BOSS.shift), stats[from] - RULES.attributeMin));

export type Check = { key: string; label: string; value: string; ok: boolean };
/** The limits, one by one, for the editor and for the moderators. */
export function checksOf(file: ThreatFile, who: FileSubject): Check[] {
  const tier = TIERS[file.tier];
  const legendary = file.legendary.map((name) => attackNamed(who.abilities, name));
  const points = legendary.reduce((sum, a) => sum + pointsFor(a), 0);
  const weak = who.weaknesses.length + file.weakPoints.length;
  return [
    { key: "phases", label: "Phases", value: `${file.phases.length} of ${tier.phases}`, ok: file.phases.length >= 1 && file.phases.length <= tier.phases },
    { key: "telegraph", label: "Telegraphed attacks", value: `${file.telegraph ? 1 : 0} of 1`, ok: true },
    { key: "legendary", label: "Legendary attacks", value: `${file.legendary.length} of ${BOSS.legendary}, ${points} of ${tier.points} points`, ok: file.legendary.length <= BOSS.legendary && points <= tier.points },
    { key: "arena", label: "Arena", value: file.arena ? "1 of 1" : "None", ok: true },
    { key: "ways", label: "Other ways to stop them", value: `${file.ways.length} of ${tier.ways}`, ok: file.ways.length >= 1 && file.ways.length <= tier.ways },
    { key: "weakness", label: "Something to exploit", value: weak === 0 ? "Nothing" : [who.weaknesses.length > 0 && `${who.weaknesses.length} on the sheet`, file.weakPoints.length > 0 && `${file.weakPoints.length} weak ${file.weakPoints.length === 1 ? "point" : "points"}`].filter(Boolean).join(", "), ok: weak > 0 },
  ];
}

/** Everything that keeps this file from being used, with where to fix it. */
export function fileProblems(file: ThreatFile, who: FileSubject): FileProblem[] {
  const out: FileProblem[] = [];
  const add = (at: string, message: string) => void out.push({ at, message });
  const tier = TIERS[file.tier];
  const attack = (name: string) => attackNamed(who.abilities, name);
  const label = tier.label === "Elite" ? "An Elite" : "A Boss";

  if (file.phases.length > tier.phases) add("phases", `${label} has at most ${tier.phases} phases.`);
  file.phases.forEach((p, i) => {
    if (i === 0 && p.when) add("phases.0.when", "The first phase is where the fight starts.");
    if (i > 0 && !p.when) add(`phases.${i}.when`, "Say when this phase begins.");
    if (p.when?.on === "landed" && !attack(p.when.ability)) add(`phases.${i}.when`, `${who.name} has no attack called ${p.when.ability}.`);
    if (p.when?.on === "goals" && p.when.at > file.goals.length) add(`phases.${i}.when`, "There are not that many objectives.");
    const before = file.phases.slice(1, i).map((x) => x.when);
    if (p.when?.on === "hp" && before.some((w) => w?.on === "hp" && w.at <= (p.when as { at: number }).at)) add(`phases.${i}.when`, "This has to be lower than the phase before it.");
    if (p.when?.on === "round" && before.some((w) => w?.on === "round" && w.at >= (p.when as { at: number }).at)) add(`phases.${i}.when`, "This has to be later than the phase before it.");
    if (p.shift) {
      const most = mostShift(who.stats, p.shift.from);
      if (p.shift.from === p.shift.to) add(`phases.${i}.shift`, "Choose two different attributes.");
      else if (p.shift.points > most) add(`phases.${i}.shift`, most > 0 ? `At most ${most} points can leave ${ATTRIBUTES[p.shift.from].label}.` : `${ATTRIBUTES[p.shift.from].label} has nothing to spare.`);
    }
    for (const name of p.moves ?? []) if (!attack(name)) add(`phases.${i}.moves`, `${who.name} has no attack called ${name}.`);
  });

  if (file.telegraph && !attack(file.telegraph)) add("telegraph", `${who.name} has no attack called ${file.telegraph}.`);
  if (file.legendary.length > BOSS.legendary) add("legendary", `At most ${BOSS.legendary} attacks can be legendary.`);
  if (new Set(file.legendary.map(nameKey)).size !== file.legendary.length) add("legendary", "Choose two different attacks.");
  for (const name of file.legendary) {
    if (!attack(name)) add("legendary", `${who.name} has no attack called ${name}.`);
    if (file.telegraph && same(name, file.telegraph)) add("legendary", `${name} is telegraphed, so it cannot be legendary too.`);
  }
  const points = file.legendary.reduce((sum, name) => sum + pointsFor(attack(name)), 0);
  if (points > tier.points) add("legendary", `Together these cost ${points} points, and ${label.toLowerCase()} has ${tier.points} each round.`);
  for (const a of attacksOf(who.abilities)) if (a.extra === "ultimate" && !(file.telegraph && same(a.name, file.telegraph)) && !file.legendary.some((name) => same(a.name, name))) add("telegraph", `${a.name} is an ultimate, so it has to be telegraphed or legendary.`);

  if (file.weakPoints.length > BOSS.weakPoints) add("weakPoints", `At most ${BOSS.weakPoints} weak points.`);
  file.weakPoints.forEach((w, i) => {
    if (w.phase > file.phases.length) add(`weakPoints.${i}.phase`, "There is no such phase.");
    if (file.weakPoints.slice(0, i).some((x) => x.type === w.type)) add(`weakPoints.${i}.type`, `Another weak point already answers to ${DAMAGE[w.type].label.toLowerCase()} damage.`);
  });
  if (who.weaknesses.length + file.weakPoints.length === 0) add("weakPoints", `${who.name} has no weakness on their sheet, so give them a weak point.`);

  if (file.goals.length > BOSS.goals) add("goals", `At most ${BOSS.goals} objectives.`);
  const work = goalRounds(file.goals);
  if (work > GOALS_MOST || (work < GOALS_LEAST && file.goals.length > 0 && file.ways.some((w) => w.how === "goals"))) add("goals", `Stopping the plan has to be ${GOALS_LEAST} to ${GOALS_MOST} rounds of work in all. This is ${work}.`);

  if (file.ways.length === 0) add("ways", "Choose at least one other way to stop them. Nobody should have to win by force alone.");
  if (file.ways.length > tier.ways) add("ways", `${label} has at most ${tier.ways} other ${tier.ways === 1 ? "way" : "ways"} to be stopped.`);
  if (new Set(file.ways.map((w) => w.how)).size !== file.ways.length) add("ways", "Choose different ways.");
  for (const w of file.ways) {
    if (w.how === "goals" && file.goals.length === 0) add("goals", "Stopping the plan needs at least one objective.");
    if (w.how === "spot" && file.weakPoints.length === 0) add("weakPoints", "Breaking the weak point needs a weak point.");
    if (w.how === "holdout" && (w.round < tier.holdout || w.round > 15)) add("ways", `${label} has to be held out against until round ${tier.holdout} at least, and 15 at most.`);
    if (w.how === "riddle" && !answersOf(w.answer).length) add("ways", "The answer needs letters or numbers in it.");
  }
  if (file.rage !== null && file.rage < tier.rage) add("rage", `The breaking point of ${label.toLowerCase()} cannot come before round ${tier.rage}.`);
  return out;
}

/** Everything that counts as the right answer. One on each line. */
export const answersOf = (answer: string) => answer.split("\n").map(nameKey).filter(Boolean);
export const isAnswer = (answer: string, guess: string) => answersOf(answer).includes(nameKey(guess));

/** The same file without the answer, for everybody who is not its writer. */
export type OpenFile = Omit<ThreatFile, "ways"> & { ways: (Exclude<Way, { how: "riddle" }> | { how: "riddle"; question: string; clues: number })[] };
export const openFile = (file: ThreatFile): OpenFile => ({ ...file, ways: file.ways.map((w) => (w.how === "riddle" ? { how: w.how, question: w.question, clues: w.clues.filter(Boolean).length } : w)) });

export function whenLine(w: When | null): string {
  if (!w) return "From the start";
  if (w.on === "hp") return `At ${w.at}% of their HP`;
  if (w.on === "round") return `From round ${w.at}`;
  if (w.on === "goals") return w.at === 1 ? "Once an objective is done" : `Once ${w.at} objectives are done`;
  return `Once ${w.ability} has landed`;
}
export const shiftLine = (s: NonNullable<Phase["shift"]>) => `${s.points} points move from ${ATTRIBUTES[s.from].label} to ${ATTRIBUTES[s.to].label}`;
export function wayLine(w: OpenFile["ways"][number]): string {
  if (w.how === "goals") return "Finish every objective";
  if (w.how === "holdout") return `Have half of you standing at the end of round ${w.round}, or any after it`;
  if (w.how === "spot") return `Hit a weak point ${w.hits} times for each hero`;
  return "Solve the riddle";
}
export const spotLine = (w: WeakPoint) => `${DAMAGE[w.type].label} and precise attacks hit it, for half as much again${w.leaves ? `, and leave them ${STATUS[w.leaves].label.toLowerCase()}` : ""}`;

/** HP for this many heroes. `base` is what they have in a duel. */
export const bossHp = (base: number, tier: TierKey, heroes: number) => Math.round(base * (TIERS[tier].hp + (heroes - TIERS[tier].against) * BOSS.hpEach));

/** Where a new file starts, with a sensible guess from their sheet. */
export function blankFile(who: FileSubject): ThreatFile {
  const ultimate = attacksOf(who.abilities).find((a) => a.extra === "ultimate");
  const strongest = [...attacksOf(who.abilities)].sort((a, b) => b.cost + b.cooldown * 4 - (a.cost + a.cooldown * 4))[0];
  return { tier: "ELITE", intro: "", defeat: "", arena: null, phases: [{ name: "Round one", words: "", when: null, shift: null, moves: null }], telegraph: (ultimate ?? strongest)?.name ?? null, legendary: [], weakPoints: [], goals: [], ways: [], rage: null };
}
/** What the database holds. It was checked on the way in. */
export const readFile = (value: unknown) => value as ThreatFile;
