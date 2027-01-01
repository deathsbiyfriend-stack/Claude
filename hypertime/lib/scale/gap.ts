import type { Status } from "../powers";
import { LEVERAGE, PLAIN_SCALE, SCALE, stepOf, type Effort, type LeverageKey, type Restraint } from "./rules";

/** What a hit is worth between two people of different sizes. It comes last, after weaknesses, resistances and guard. */
export type Sized = { /** From their sheet. Plain Street when nobody has said. */ scale?: number; /** What the staff made of it for this one fight. */ shift?: number; restraint?: Restraint | null; statuses?: Status[] };

export const sizeOf = (f: Sized) => (f.scale ?? PLAIN_SCALE) + (f.shift ?? 0);
const lowOf = (f: Sized) => f.statuses?.find((s) => s.key === "low")?.down ?? 0;
/** How much bigger `to` is than `from`, in tenths of a step. Somebody who was brought low comes closer to the smaller one, and never ends up below them. */
export function gapBetween(from: Sized, to: Sized): number {
  const gap = sizeOf(to) - sizeOf(from);
  return gap > 0 ? Math.max(0, gap - lowOf(to)) : Math.min(0, gap + lowOf(from));
}
/** Whether there is anything to hold back from. */
export const mayHold = (from: Sized, to: Sized) => -gapBetween(from, to) >= SCALE.underdog;
/** Whether this is somebody they could break. */
export const couldCrush = (from: Sized, to: Sized) => -gapBetween(from, to) >= SCALE.crush;
/** What somebody does unless they say otherwise. */
export const holdsAnyway = (from: Sized, to: Sized) => from.restraint === "NEVER" && couldCrush(from, to);
export const holdsBack = (from: Sized, to: Sized, how: Effort) => mayHold(from, to) && (how.hold ?? holdsAnyway(from, to));

/** How a smaller person's hit got to count in full. */
export type WayKey = "weakness" | "spot" | "prepared" | "equalizer" | Exclude<LeverageKey, "tide">;
export type GapLog = {
  /** In tenths of a step. Above 0, whoever was hit is the bigger one. */
  gap: number;
  /** How big the two of them were in this fight, whoever attacked first. */
  sizes: [number, number];
  /** What was done to the hit. */
  by: number;
  /** The damage before any of this. */
  was: number;
  way?: { how: WayKey; label: string };
  /** The bigger one held back, or chose not to. */
  held?: boolean;
  allOut?: boolean;
  /** They never kill, and did this anyway. */
  broke?: boolean;
  /** Where the damage was raised to, or stopped. */
  least?: number;
  most?: number;
  /** Too little came through to leave anything behind. */
  shallow?: boolean;
  /** What it was that brought them low, and by how much. */
  low?: { by: number; source: string };
};

export type Found = { kind: "broad" | "specific" | "suppress"; label: string } | null;
type Hit = { from: Sized; to: Sized; /** After guard. 0 is an immunity. */ net: number; /** The full HP they would have in a duel. */ full: number; strike: boolean; equalizer: boolean; weak: Found; spot: string | null; how: Effort; guarded: boolean; /** What an attack on a whole side does to each of them. */ wide: number };

export function crossGap(h: Hit): { damage: number; log: GapLog | null } {
  const gap = gapBetween(h.from, h.to);
  const sizes: GapLog["sizes"] = [sizeOf(h.from), sizeOf(h.to)];
  // What they cannot stand brings them low for everybody, whoever it came from.
  const low = h.net > 0 && h.weak && h.weak.kind !== "broad" ? { low: { by: h.weak.kind === "suppress" ? SCALE.shut : SCALE.low, source: h.weak.label } } : {};
  if (h.net <= 0 || gap === 0) return { damage: h.net, log: h.net > 0 && h.weak && low.low ? { gap: 0, sizes, by: 1, was: h.net, ...low } : null };
  const log = (damage: number, part: Omit<GapLog, "gap" | "was" | "sizes">) => ({ damage, log: { gap, sizes, was: h.net, ...part, ...low } });

  if (gap < 0) {
    const held = holdsBack(h.from, h.to, h.how);
    const lead = held ? Math.max(0, -gap - SCALE.holds) : -gap;
    const by = Math.min(SCALE.biggerMost, 1 + SCALE.bigger * lead);
    const damage = Math.max(1, Math.floor(h.net * by + 1e-9));
    if (held) {
      const most = Math.max(1, Math.floor(h.full * SCALE.quarter));
      return log(Math.min(damage, most), { by, held, ...(damage > most && { most }) });
    }
    if (-gap < SCALE.crush) return log(damage, { by });
    const least = Math.ceil(h.full * SCALE.quarter * (h.guarded ? 0.5 : 1) * h.wide);
    return log(Math.max(damage, least), { by, allOut: true, ...(h.from.restraint === "NEVER" && { broke: true }), ...(damage < least && { least }) });
  }

  const [way, share] = wayThrough(h);
  if (way) {
    const least = h.weak?.kind === "specific" ? Math.ceil(h.full * SCALE.weakFloor * h.wide) : 0;
    // The Spotlight has to be worth its point, even for a hit that is as hard as it can be.
    const most = gap > SCALE.one ? Math.max(1, Math.floor(h.full * share * (h.how.spotlight ? SCALE.spotlight : 1) * h.wide)) : Infinity;
    return log(Math.min(most, Math.max(h.net, least)), { by: 1, way, ...(h.net < least && { least }), ...(h.net > most && { most }) });
  }
  if (gap < SCALE.underdog) {
    const by = 1 - SCALE.slight * gap;
    return log(Math.floor(h.net * by + 1e-9), { by });
  }
  if (gap <= SCALE.one) return log(Math.floor(h.net * SCALE.half), { by: SCALE.half });
  if (gap > SCALE.two || h.strike) return log(0, { by: 0, shallow: true });
  const most = Math.max(1, Math.floor(h.full * SCALE.tenthMost * h.wide));
  const damage = Math.floor(h.net * SCALE.tenth + 1e-9);
  return log(Math.min(damage, most), { by: SCALE.tenth, shallow: true, ...(damage > most && { most }) });
}

/** How it gets through, if it does, and the most it can take from somebody far bigger. Several ways at once count as the best of them. */
function wayThrough({ from, equalizer, weak, spot, how }: Hit): [GapLog["way"] | null, number] {
  const { through } = SCALE;
  const ways: [NonNullable<GapLog["way"]>, number][] = [];
  if (weak) ways.push([{ how: "weakness", label: weak.label }, through[weak.kind]]);
  if (spot) ways.push([{ how: "spot", label: spot }, through.spot]);
  if (from.statuses?.some((s) => s.key === "prepared")) ways.push([{ how: "prepared", label: "Prepared for this" }, through.prepared]);
  if (equalizer && stepOf(from.scale ?? PLAIN_SCALE) < 3) ways.push([{ how: "equalizer", label: "Equalizer" }, through.equalizer]);
  if (how.leverage && how.leverage !== "tide") ways.push([{ how: how.leverage, label: LEVERAGE[how.leverage].label }, how.leverage === "gambit" ? through.gambit * (how.points ?? 0) : through[how.leverage]]);
  return [ways[0]?.[0] ?? null, Math.max(0, ...ways.map(([, share]) => share))];
}
