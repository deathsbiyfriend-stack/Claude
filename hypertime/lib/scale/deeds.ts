import type { Fighter, TurnEvent } from "../combat-engine";
import { isGood, type Status } from "../powers";
import type { AttackLog } from "../stats";
import { mayHold, sizeOf } from "./gap";
import { DEFY, LEVERAGE, SCALE, spends, SPOTLIGHT, startingLeverage, PLAIN_SCALE, type Effort, type LeverageKey } from "./rules";

/** What people do about a gap during a fight: spend their leverage, prepare, and refuse to go down. */

/** Spent for good, like an ultimate: see SPENT in the duel rules. */
const ONCE = 999;
export const PLAN = "prepare";

/** Whether somebody on the other side is a whole step bigger. Only then is there any leverage. */
export const isUnderdog = (f: Fighter, foes: Fighter[]) => foes.some((x) => sizeOf(x) - sizeOf(f) >= SCALE.underdog);
/** The points they have left. None, when nobody here is bigger. */
export const leverageOf = (f: Fighter) => f.leverage ?? startingLeverage(f.scale ?? PLAIN_SCALE);

/** Why this cannot be added to a move now, in a few words, or null. `target` is whoever an attack is for. */
export function whyNotHow(f: Fighter, foes: Fighter[], how: Effort, move: { attack: boolean; target?: Fighter | null }): string | null {
  if (how.hold != null && move.target && !mayHold(f, move.target)) return how.hold ? "There is nothing to hold back from" : null;
  const cost = spends(how, leverageOf(f));
  if (!how.leverage && !how.spotlight) return null;
  if (!isUnderdog(f, foes)) return "Leverage is for whoever is up against somebody bigger";
  if (!move.attack && (how.spotlight || how.leverage !== "tide")) return "That goes with an attack";
  const least = (how.leverage ? LEVERAGE[how.leverage].cost : 0) + (how.spotlight ? SPOTLIGHT.cost : 0);
  const left = leverageOf(f);
  if (least > left || cost > left) return left === 0 ? "No leverage left in this fight" : `Takes ${least}, and there ${left === 1 ? "is 1" : `are ${left}`} left`;
  // Against somebody smaller they are holding back, or ought to be thinking about it.
  return move.target && move.attack && how.leverage !== "tide" && mayHold(f, move.target) ? "Not against somebody smaller" : null;
}

/** The same choices, with what the gambit is worth written in. */
export const weigh = (f: Fighter, how: Effort): Effort => (how.leverage === "gambit" ? { ...how, points: leverageOf(f) } : how);

export type Spent = { key: LeverageKey | null; spotlight?: true; points: number; left: number };
/** Pays for it, and turns the tide if that is what it was. Before the move itself. */
export function use(f: Fighter, how: Effort, events: { push: (e: TurnEvent) => unknown }): Spent | null {
  if (!how.leverage && !how.spotlight) return null;
  const points = spends(how, leverageOf(f));
  f.leverage = leverageOf(f) - points;
  if (how.leverage === "tide") {
    const energy = Math.min(f.maxEnergy - f.energy, Math.ceil(f.maxEnergy * SCALE.tide));
    f.energy += energy;
    f.statuses = f.statuses.filter((s) => isGood(s.key));
    events.push({ type: "tide", who: f.name, energy });
  }
  return { key: how.leverage ?? null, ...(how.spotlight && { spotlight: true }), points, left: f.leverage };
}

/** Why somebody cannot take a turn to prepare, or null. */
export const whyNoPlan = (f: Fighter, foes: Fighter[]) => (!isUnderdog(f, foes) ? "Only against somebody bigger" : f.cooldowns[PLAN] ? "Once in a fight" : null);
/** They keep their guard up while they do it. What they come up with waits for their next attack. */
export function prepare(f: Fighter) {
  f.defending = true;
  f.cooldowns = { ...f.cooldowns, [PLAN]: ONCE };
  f.statuses = [...f.statuses, { key: "prepared", turns: ONCE }];
}
export const unprepare = (f: Fighter) => void (f.statuses = f.statuses.filter((s) => s.key !== "prepared"));

/** The hit that should have ended it. True when they are still standing, with 1 HP and nothing burning. */
export function defies(f: Fighter, foes: Fighter[], events: { push: (e: TurnEvent) => unknown }): boolean {
  if (f.hp > 0 || leverageOf(f) < DEFY.cost || !isUnderdog(f, foes)) return false;
  f.hp = 1;
  f.leverage = leverageOf(f) - DEFY.cost;
  f.statuses = f.statuses.filter((s) => !s.tick);
  events.push({ type: "defied", who: f.name });
  return true;
}

/** Brings somebody closer to everybody below them, for a while. A second time never adds up, and it only matters where there is somebody smaller to make use of it. */
export function lower(to: Fighter, by: number, source: string, others: Fighter[], events: { push: (e: TurnEvent) => unknown }) {
  if (to.hp === 0 || !others.some((x) => sizeOf(x) < sizeOf(to))) return;
  const was = to.statuses.find((s) => s.key === "low");
  const next: Status = { key: "low", turns: 2, down: Math.max(by, was?.down ?? 0) };
  to.statuses = [...to.statuses.filter((s) => s !== was), next];
  events.push({ type: "low", who: to.name, by: next.down!, source });
}
/** What a hit with something they cannot stand does to them, on top of the damage. */
export const bringLow = (to: Fighter, log: AttackLog | null, others: Fighter[], events: { push: (e: TurnEvent) => unknown }) => void (log?.gap?.low && lower(to, log.gap.low.by, log.gap.low.source, others, events));

/** Whether what an attack leaves behind takes hold at all. */
export const sinksIn = (log: AttackLog | null) => !log?.gap?.shallow;
