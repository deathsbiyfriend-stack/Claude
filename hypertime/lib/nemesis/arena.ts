import { DAMAGE, EXTRAS, extraOf, STATUS, isDamageType, isExtra, type DamageType, type ExtraKey, type StatusKey } from "../powers";
import type { Change, Field } from "../stats";

/**
 * Where a boss fight happens. An arena plays no favourites: whatever it does, it does to everybody in it. Admins can add
 * more, from this closed list of what an arena can do. Safe in the browser.
 */
export type ArenaEffect =
  | { kind: "type"; type: DamageType; /** In percent: 50 is half as much again, -25 is a quarter less. */ by: number }
  | { kind: "ban"; extra: ExtraKey }
  | { kind: "status"; status: StatusKey; /** Every so many rounds. */ every: number }
  | { kind: "tick"; /** Percent of their full HP, each round. */ share: number; from: number }
  | { kind: "mend"; share: number }
  | { kind: "barren" }
  | { kind: "mirrors" }
  | { kind: "cover"; /** Percent more guard. */ by: number };
export type ArenaKind = ArenaEffect["kind"];
export type Arena = { key: string; name: string; about: string; effects: ArenaEffect[] };

/** What an arena may leave on everybody. Nothing here takes away a turn. */
export const ARENA_STATUSES = ["exposed", "blinded", "weakened", "deafened"] as const satisfies StatusKey[];
export const ARENA_KINDS: Record<ArenaKind, { label: string; does: string }> = {
  type: { label: "One kind of damage does more or less", does: "Good for floods, storms and burning buildings." },
  ban: { label: "One kind of attack does not work", does: "Nobody can use an attack with that extra." },
  status: { label: "Something happens to everybody", does: "Every so many rounds, for one round." },
  tick: { label: "It wears everybody down", does: "A share of their full HP, every round." },
  mend: { label: "It heals everybody", does: "A share of their full HP, every round." },
  barren: { label: "Nothing heals here", does: "No health packs, and no draining." },
  mirrors: { label: "Nobody finds an opening", does: "Intelligence does not get anybody past a guard." },
  cover: { label: "There is cover everywhere", does: "Everybody has more guard." },
};

/** "Blinded" is what an attack leaves behind, "precise" is what an attack is. */
export const banned = (extra: ExtraKey) => (extraOf(extra)?.leaves ? `Attacks that leave somebody ${EXTRAS[extra].label.toLowerCase()} do not work here` : `${EXTRAS[extra].label} attacks do not work here`);
export function effectLine(e: ArenaEffect): string {
  switch (e.kind) {
    case "type":
      return `${DAMAGE[e.type].label} hits do ${Math.abs(e.by)}% ${e.by > 0 ? "more" : "less"}.`;
    case "ban":
      return `${banned(e.extra)}.`;
    case "status":
      return `Everybody is ${STATUS[e.status].label.toLowerCase()} every ${e.every === 1 ? "round" : e.every === 2 ? "second round" : e.every === 3 ? "third round" : `${e.every} rounds`}.`;
    case "tick":
      return `${e.from > 1 ? `From round ${e.from}, everybody` : "Everybody"} loses ${e.share}% of their full HP each round.`;
    case "mend":
      return `Everybody still standing gets ${e.share}% of their full HP back each round.`;
    case "barren":
      return "Nothing heals here.";
    case "mirrors":
      return "Nobody finds an opening here.";
    case "cover":
      return `Everybody has ${e.by}% more guard.`;
  }
}

/** The first eight. Admins can change them, add to them, or put one away. */
export const FIRST_ARENAS: Arena[] = [
  { key: "flooded", name: "Flooded Streets", about: "The harbour wall is gone. Everything below the second floor is water, and the power lines are down.", effects: [{ kind: "type", type: "electric", by: 50 }, { kind: "type", type: "heat", by: -25 }] },
  { key: "blackout", name: "Blackout", about: "Every light in the city went out at once. Aim at the sound and hope.", effects: [{ kind: "ban", extra: "precise" }, { kind: "ban", extra: "blinded" }] },
  { key: "storm", name: "The Storm", about: "Wind that takes the breath out of you, and rain that takes your footing.", effects: [{ kind: "status", status: "exposed", every: 3 }] },
  { key: "lazarus", name: "Lazarus Chamber", about: "Green light on the ceiling, green water on the floor. Nothing stays hurt for long down here.", effects: [{ kind: "mend", share: 2 }] },
  { key: "ruins", name: "The Ruins", about: "Half a building, and most of it is about to come down. There is a wall to hide behind everywhere you look.", effects: [{ kind: "cover", by: 25 }, { kind: "type", type: "kinetic", by: 25 }] },
  { key: "mirrors", name: "Hall of Mirrors", about: "Forty of them, and one is real. Nobody knows where to look.", effects: [{ kind: "mirrors" }] },
  { key: "warzone", name: "Warzone", about: "It was somebody else’s war before you got here, and they are still shooting.", effects: [{ kind: "tick", share: 2, from: 5 }] },
  { key: "phantom", name: "The Phantom Zone", about: "No sound, no weight, no time. Whatever you lose here, you do not get back.", effects: [{ kind: "barren" }] },
];

const whole = (n: unknown, least: number, most: number) => typeof n === "number" && Number.isInteger(n) && n >= least && n <= most;
/** What the database holds, checked. */
export const readEffects = (value: unknown): ArenaEffect[] =>
  (Array.isArray(value) ? (value as Record<string, unknown>[]) : []).filter((e) => {
    if (e.kind === "type") return isDamageType(e.type) && whole(e.by, -75, 75) && e.by !== 0;
    if (e.kind === "ban") return isExtra(e.extra);
    if (e.kind === "status") return (ARENA_STATUSES as readonly unknown[]).includes(e.status) && whole(e.every, 2, 10);
    if (e.kind === "tick") return whole(e.share, 1, 10) && whole(e.from, 1, 20);
    if (e.kind === "mend") return whole(e.share, 1, 5);
    if (e.kind === "cover") return whole(e.by, 5, 50);
    return e.kind === "barren" || e.kind === "mirrors";
  }) as unknown as ArenaEffect[];

/** What this place adds to a hit of this type. */
export function arenaField(arena: Arena | null, type: DamageType | null): Field {
  const field: Field & { more: Change[]; also: Change[] } = { more: [], also: [] };
  for (const e of arena?.effects ?? []) {
    if (e.kind === "type" && e.type === type) (e.by > 0 ? field.more : field.also).push({ kind: e.by > 0 ? "arena" : "calm", label: arena!.name, by: 1 + e.by / 100 });
    if (e.kind === "cover") field.guard = (field.guard ?? 1) * (1 + e.by / 100);
    if (e.kind === "mirrors") field.noOpenings = true;
  }
  return field;
}
export const bannedHere = (arena: Arena | null, extra: ExtraKey | null) => Boolean(extra && arena?.effects.some((e) => e.kind === "ban" && e.extra === extra));
export const nothingHeals = (arena: Arena | null) => Boolean(arena?.effects.some((e) => e.kind === "barren"));
