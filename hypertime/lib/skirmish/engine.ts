import { begin, chosen, defendRestores, finish, IllegalMove, spend, whyNot, type Fighter, type FighterSnapshot, type TurnEvent } from "../combat-engine";
import { castSupport, give, shelter, unfocus, whyNoSupport, wound, type Haven, type SupportLog, type Watch } from "../mending";
import type { Hit } from "../nemesis/engine";
import { afflict, costsTurn, extraOf, has, type StatusKey } from "../powers";
import { RULES } from "../rules";
import { energyCost, isMove, isSupport, liveSpeed, resolveAttack, shutDownBy, type AbilitySpec, type AttackLog } from "../stats";
import { bringLow, defies, prepare, sinksIn, unprepare, use, weigh, whyNoPlan, whyNotHow, type Spent } from "../scale/deeds";
import type { Effort } from "../scale/rules";
import { SKIRMISH } from "./rules";

/**
 * A skirmish: two teams against each other, up to four on each side. The sides take turns, one move at a time, and anybody
 * on a side who has not moved this round may make it. So nobody waits for one person in a different time zone, and a team
 * of four cannot knock somebody out before they have had a chance to move. A hit is worked out exactly as in a duel, and
 * there are no dice. Pure, so the browser can show what a move will do before anybody makes it.
 */
export type SideKey = "A" | "B";
export const SIDES: SideKey[] = ["A", "B"];
export const across = (side: SideKey): SideKey => (side === "A" ? "B" : "A");

/** What somebody did, for the summary. `healed` counts shields as well, for what they really took. */
export type Tally = { damage: number; healed: number; stepped: number; taken: number; weak: number; left: number; moves: number };
export const NO_TALLY: Tally = { damage: 0, healed: 0, stepped: 0, taken: 0, weak: 0, left: 0, moves: 0 };
export type Corner = Fighter & {
  side: SideKey;
  /** DOWN can be brought back, OUT cannot: they gave up, or their character left play. */
  state: "IN" | "DOWN" | "OUT";
  /** The last round they moved in. */
  moved: number;
  /** Moves in a row that the clock made for them. */
  missed: number;
  covering: string | null;
  watch: Watch | null;
  revived: boolean;
  tally: Tally;
};
/** `silence`: everybody let the clock run out, so nobody has earned it. */
export type How = "downed" | "rounds" | "silence" | "called";
export type Outcome = { winner: SideKey | null; how: How };
export type SkirmishState = {
  round: number;
  /** Whoever opens every round: the side with the fastest person on it. */
  first: SideKey;
  /** Whose move it is. */
  side: SideKey;
  havens: Record<SideKey, Haven | null>;
  outcome: Outcome | null;
};
export type Skirmish = { names: Record<SideKey, string>; /** The fight is over after this many rounds. */ limit: number; friendlyFire: boolean; fighters: Corner[]; s: SkirmishState };

export type SkirmishEvent =
  | TurnEvent
  | { type: "round"; round: number }
  | { type: "haven"; name: string; side: SideKey; healed: { name: string; healed: number }[]; over: boolean }
  | { type: "down"; who: string }
  | { type: "missed"; who: string }
  | { type: "left"; who: string; silent?: boolean };

export type SkirmishAction =
  | { type: "strike"; on: string }
  | { type: "ability"; abilityId: string; /** Whoever it is for. Nobody, when it reaches everybody by itself. */ on?: string[] }
  | { type: "defend" }
  | { type: "prepare" }
  | { type: "cover"; on: string }
  | { type: "item"; name: string; heal: number; on?: string | null }
  | { type: "yield" };

export type SkirmishLog = {
  version: 3;
  encounterId: string;
  names: Record<SideKey, string>;
  round: number;
  side: SideKey;
  action: SkirmishAction["type"] | /** Nobody chose these: the first post of a fight, and the last one when the clock or a moderator ended it. */ "start" | "end";
  move: string;
  actor: FighterSnapshot;
  hits: Hit[];
  /** Whoever was covered, or given a health pack. */
  on: FighterSnapshot | null;
  healed: number;
  energySpent: number;
  energyRestored: number;
  support?: SupportLog;
  /** What they spent on this move. */
  spent?: Spent;
  /** What happened since the post before this one, without anybody choosing it. */
  before: SkirmishEvent[];
  events: SkirmishEvent[];
  outcome: Outcome | null;
  /** On the first post: who is on which side. */
  teams?: Record<SideKey, string[]>;
  /** On the last one: what everybody did, best first, and what a win paid. */
  summary?: SummaryRow[];
  coins?: number;
};

const copy = <T>(value: T): T => structuredClone(value);
type Field = Pick<Skirmish, "fighters">;
export const sideOf = (b: Field, side: SideKey) => b.fighters.filter((f) => f.side === side);
export const standing = (b: Field, side?: SideKey) => b.fighters.filter((f) => f.state === "IN" && (!side || f.side === side));
/** Stopped by something, so that they will lose their move this round unless somebody on their side cleanses it first. */
export const stuck = (f: Corner) => f.statuses.some((s) => costsTurn(s.key) && s.fresh);
/** Everybody on a side who may make a move now. */
export const ready = (b: Field & Pick<Skirmish, "s">, side: SideKey) => standing(b, side).filter((f) => f.moved < b.s.round && !stuck(f));
/** Everybody who can take the move that is due. */
export const upNow = (b: Skirmish) => (b.s.outcome ? [] : ready(b, b.s.side));

const shot = (f: Fighter, before: number): FighterSnapshot => ({ characterId: f.characterId, name: f.name, hp: f.hp, maxHp: f.maxHp, energy: f.energy, maxEnergy: f.maxEnergy, hpBefore: before });

/** One hit, worked out and not yet done. `wide` is for an attack that hits a whole side. */
export const hitOn = (from: Fighter, to: Fighter, ability: AbilitySpec | null, wide = false, how: Effort = {}): { damage: number; log: AttackLog } =>
  resolveAttack(from, to, ability ?? undefined, RULES, wide ? { also: [{ kind: "wide", label: "Hits everybody", by: RULES.sweepHit }] } : {}, how);

/** Whether this attack goes for everybody at once. Against one person it is an ordinary hit. */
export const sweeps = (b: Field, by: Corner, ability: AbilitySpec | null) => ability?.extra === "sweeping" && standing(b, across(by.side)).length > 1;

/** Whoever a hit really lands on: the person it was meant for, somebody covering them, or their bodyguard. Nobody steps in front of something that drains, and nobody is in time for an underdog's gambit. */
export function takes(b: Field, by: Corner, id: string, ability: AbilitySpec | null, how: Effort = {}): { to: Corner; meantFor: string | null; less: number } {
  const meant = standing(b).find((f) => f.characterId === id)!;
  if (how.leverage === "gambit") return { to: meant, meantFor: null, less: 0 };
  const near = standing(b, meant.side).filter((f) => f !== by && f !== meant);
  const cover = near.find((f) => f.covering === id);
  if (cover) return { to: cover, meantFor: meant.name, less: 0 };
  const guard = ability?.extra === "draining" ? undefined : near.find((f) => f.watch?.on === id);
  return guard ? { to: guard, meantFor: meant.name, less: guard.watch!.less } : { to: meant, meantFor: null, less: 0 };
}

/** Why somebody cannot use one of their moves now, in a few words, or null. */
export function whyNotHere(b: Skirmish, f: Corner, ability: AbilitySpec): string | null {
  return whyNot(f, ability) ?? (isSupport(ability) ? whyNoSupport(f, ability, sideOf(b, f.side), { haven: b.s.havens[f.side] }) : null);
}
/** Everybody on the other side, which is who somebody needs leverage against. */
export const foesOf = (b: Field, f: Corner) => standing(b, across(f.side));
/** Everybody an attack may be aimed at. */
export const inReach = (b: Skirmish, f: Corner) => [...standing(b, across(f.side)), ...(b.friendlyFire ? standing(b, f.side).filter((x) => x !== f && x.characterId !== f.characterId) : [])];

// ---- What everybody did

export type SummaryRow = { id: string; name: string; side: SideKey; score: number; best: boolean; hp: number; maxHp: number; state: Corner["state"] } & Tally;
/** Damage counts once. Whatever somebody did for the others counts half as much again: healing, shields, and hits they took for them. */
export const scoreOf = (t: Tally) => Math.round(t.damage + SKIRMISH.helps * (t.healed + t.taken));
/** Everybody, with the one who did the most first. */
export function summarize(b: Field): SummaryRow[] {
  const rows = b.fighters.map((f) => ({ id: f.characterId, name: f.name, side: f.side, hp: f.hp, maxHp: f.maxHp, state: f.state, ...f.tally, score: scoreOf(f.tally), best: false }));
  rows.sort((x, y) => y.score - x.score || y.moves - x.moves);
  if (rows[0]?.score > 0) rows[0].best = true;
  return rows;
}
/** How much of their HP a side has left, all of them together, between 0 and 1. Whoever gave up took theirs with them. */
export const left = (b: Field, side: SideKey) => standing(b, side).reduce((n, f) => n + f.hp, 0) / Math.max(1, sideOf(b, side).reduce((n, f) => n + f.maxHp, 0));

/** Runs one move on a copy, and hands back the copy with what happened. */
class Run {
  b: Skirmish;
  events: SkirmishEvent[] = [];
  constructor(from: Skirmish) {
    this.b = copy(from);
  }
  find(id: string | null | undefined) {
    return this.b.fighters.find((f) => f.characterId === id);
  }
  /** Healing and shields count for whoever they came from. */
  credit(id: string | undefined, hp: number) {
    const from = this.find(id);
    if (from) from.tally.healed += hp;
  }

  land(from: Corner, to: Corner, ability: AbilitySpec | null, { wide = false, meantFor = null as string | null, less = 0, how = {} as Effort } = {}): Hit {
    const { damage: full, log } = hitOn(from, to, ability, wide, how);
    const damage = full > 0 ? Math.max(1, full - less) : 0;
    const before = to.hp;
    const { lost, shielded, shieldBy, returned } = wound(to, damage, true, how.leverage === "gambit");
    if (from.side !== to.side) {
      from.tally.damage += lost + shielded;
      if (log.changes?.some((c) => c.kind === "weak")) from.tally.weak += 1;
    }
    if (meantFor) {
      to.tally.stepped += 1;
      to.tally.taken += lost + Math.min(less, full - damage);
      // Once is once. Somebody who covers goes on doing it until their own next move.
      if (to.covering === null) to.watch = null;
    }
    this.credit(shieldBy, shielded);
    bringLow(to, log, standing(this.b, across(to.side)), this.events);
    if (to.hp === 0 && !defies(to, foesOf(this.b, to), this.events)) this.drop(to);
    else {
      this.shaken(to, lost);
      if (damage > 0 && ability && sinksIn(log)) {
        if (shutDownBy(to, ability.sources)) to.statuses = afflict(to.statuses, "suppressed", damage);
        const key = extraOf(ability.extra)?.leaves;
        if (key) this.leave(from, to, key, damage);
      }
    }
    return { target: shot(to, before), attack: log, damage, spot: null, meantFor, ...(shielded > 0 && { shielded }), ...(returned > 0 && { returned }), ...(full > damage && { less: full - damage }) };
  }
  leave(from: Corner, to: Corner, key: StatusKey, damage: number) {
    const after = afflict(to.statuses, key, damage);
    this.events.push({ type: "status", who: to.name, status: key, ...(after === to.statuses && { shrugged: true }) });
    if (after === to.statuses) return;
    // What hurts at the start of a round hurts as often as it says, whether or not they have moved in this one.
    to.statuses = after.map((s) => (s.key === key && s.tick && to.moved < this.b.s.round ? { ...s, turns: s.turns + 1 } : s));
    if (from.side !== to.side) from.tally.left += 1;
  }
  /** A heavy hit ends whatever they had to concentrate on. */
  shaken(f: Corner, lost: number) {
    const { havens } = this.b.s;
    const haven = havens[f.side];
    const open = haven?.focused && haven.who === f.characterId && lost >= f.maxHp * RULES.breaksFocus;
    if (open) havens[f.side] = null;
    if (unfocus(f, lost, sideOf(this.b, f.side)) || open) this.events.push({ type: "unfocused", who: f.name });
  }
  drop(f: Corner, state: "DOWN" | "OUT" = "DOWN") {
    Object.assign(f, { state, statuses: [], defending: false, covering: null, watch: null, ...(state === "DOWN" && { hp: 0 }) });
    for (const x of this.b.fighters) {
      if (x.covering === f.characterId) x.covering = null;
      if (x.watch?.on === f.characterId) x.watch = null;
    }
    if (state === "DOWN") this.events.push({ type: "down", who: f.name });
  }

  // ---- What follows from it

  /** Whether one side has nobody left standing. */
  settle() {
    const { b } = this;
    if (b.s.outcome) return;
    const [a, z] = [standing(b, "A").length, standing(b, "B").length];
    if (a === 0 || z === 0) b.s.outcome = { winner: a > 0 ? "A" : z > 0 ? "B" : null, how: "downed" };
  }
  /** Hands the move to the other side, or to the same one when the other has nobody left to move, or to a new round. */
  pass() {
    const { b } = this;
    for (;;) {
      this.settle();
      if (b.s.outcome) return;
      const next = across(b.s.side);
      if (ready(b, next).length > 0) return void (b.s.side = next);
      if (ready(b, b.s.side).length > 0) return;
      // Nobody is left who could free them, so whoever is stuck has lost this one.
      for (const f of standing(b)) if (f.moved < b.s.round && stuck(f)) this.lose(f);
      if (b.s.round >= b.limit) {
        const lead = left(b, "A") - left(b, "B");
        b.s.outcome = { winner: Math.abs(lead) < 1e-9 ? null : lead > 0 ? "A" : "B", how: "rounds" };
        this.events.push({ type: "time" });
        return;
      }
      this.newRound();
      this.settle();
      if (b.s.outcome) return;
      // The side that opens comes next, so stand on the other one and look across.
      b.s.side = across(b.s.first);
    }
  }
  lose(f: Corner) {
    const by = f.statuses.find((s) => costsTurn(s.key) && s.fresh)!;
    f.defending = false;
    f.covering = null;
    f.statuses = f.statuses.map((s) => ({ ...s, fresh: undefined }));
    f.moved = this.b.s.round;
    this.events.push({ type: "lost", who: f.name, status: by.key });
    finish(f);
  }
  newRound() {
    const { b, events } = this;
    b.s.round += 1;
    events.push({ type: "round", round: b.s.round });
    for (const side of SIDES) {
      const haven = b.s.havens[side];
      if (!haven) continue;
      const { healed, left } = shelter(haven, sideOf(b, side));
      this.credit(haven.who, healed.reduce((n, x) => n + x.healed, 0));
      events.push({ type: "haven", name: haven.name, side, healed: healed.filter((x) => x.healed > 0), over: !left });
      b.s.havens[side] = left;
    }
    for (const f of standing(b)) {
      const from = events.length;
      begin(f, events as TurnEvent[]);
      for (const e of events.slice(from)) {
        if (e.type === "regrow") this.credit(e.by, e.healed);
        if (e.type === "tick") this.credit(e.shieldBy, e.shielded ?? 0);
      }
      if (f.hp === 0 && !defies(f, foesOf(b, f), this.events)) this.drop(f);
    }
  }
  log(encounterId: string, round: number, part: Partial<SkirmishLog> & Pick<SkirmishLog, "side" | "action" | "move" | "actor">): SkirmishLog {
    const { outcome } = this.b.s;
    return { version: 3, encounterId, names: this.b.names, round, hits: [], on: null, healed: 0, energySpent: 0, energyRestored: 0, before: [], events: this.events, outcome, ...(outcome && { summary: summarize(this.b) }), ...part };
  }
}

export const asCorner = (f: Fighter, side: SideKey): Corner => ({ ...f, side, state: "IN", moved: 0, missed: 0, covering: null, watch: null, revived: false, tally: { ...NO_TALLY } });

/** A fresh one. A tie for the fastest goes to the side that was challenged, as in a duel. */
export function startSkirmish(names: Record<SideKey, string>, settings: { limit: number | null; friendlyFire: boolean }, teams: Record<SideKey, Fighter[]>): Skirmish {
  const fastest = (side: SideKey) => Math.max(...teams[side].map(liveSpeed));
  const first: SideKey = fastest("A") > fastest("B") ? "A" : "B";
  return {
    names,
    limit: settings.limit ?? RULES.maxRounds,
    friendlyFire: settings.friendlyFire,
    fighters: SIDES.flatMap((side) => teams[side].map((f) => asCorner(f, side))),
    s: { round: 1, first, side: first, havens: { A: null, B: null }, outcome: null },
  };
}

type Done = { battle: Skirmish; log: SkirmishLog };
const over = (b: Skirmish) => {
  if (b.s.outcome) throw new IllegalMove("That fight is over.");
};

/** One move by one person. Anybody on the side whose move it is may make it, if they have not moved this round. */
export function makeMove(encounterId: string, from: Skirmish, id: string, action: SkirmishAction, how: Effort = {}): Done {
  over(from);
  const run = new Run(from);
  const { b } = run;
  const { s } = b;
  const me = run.find(id);
  if (!me || me.state === "OUT") throw new IllegalMove("That character is not in this fight.");
  const [round, before] = [s.round, me.hp];
  const part: Partial<SkirmishLog> = {};
  let move = "Strike";

  // Giving up needs no turn. Nobody has to wait to be allowed to stop.
  if (action.type === "yield") {
    const due = s.side === me.side;
    run.drop(me, "OUT");
    run.events.push({ type: "left", who: me.name });
    run.settle();
    if (!s.outcome && due && ready(b, s.side).length === 0) run.pass();
    return { battle: b, log: run.log(encounterId, round, { side: me.side, action: "yield", move: "Give up", actor: shot(me, before) }) };
  }
  if (me.state === "DOWN") throw new IllegalMove(`${me.name} is down.`);
  if (s.side !== me.side) throw new IllegalMove(`It is ${b.names[s.side]}’s move.`);
  if (me.moved >= s.round) throw new IllegalMove(`${me.name} has already moved this round.`);
  if (stuck(me)) throw new IllegalMove(`${me.name} cannot move this round, unless somebody on their side cleanses them first.`);

  me.defending = false;
  me.covering = null;
  me.watch = me.watch && me.watch.turns > 1 ? { ...me.watch, turns: me.watch.turns - 1 } : null;
  let used: AbilitySpec | null = null;
  // What they add to it is checked before anything else, and paid for.
  const foes = foesOf(b, me);
  const chosenMove = action.type === "ability" ? me.abilities.find((a) => a.id === action.abilityId && isMove(a)) : undefined;
  const attacks = action.type === "strike" || Boolean(chosenMove && !isSupport(chosenMove));
  const aimed = action.type === "strike" ? action.on : action.type === "ability" && !(chosenMove && sweeps(b, me, chosenMove)) ? action.on?.[0] : undefined;
  const wrong = whyNotHow(me, foes, how, { attack: attacks, target: attacks && aimed ? run.find(aimed) : null });
  if (wrong) throw new IllegalMove(`${wrong}.`);
  const weighed = weigh(me, how);
  const spent = use(me, how, run.events);
  if (spent) part.spent = spent;
  const aim = (on: string | undefined) => {
    const target = inReach(b, me).find((f) => f.characterId === on);
    if (!target) throw new IllegalMove(b.friendlyFire ? "Choose somebody else who is still standing." : `Choose somebody from ${b.names[across(me.side)]} who is still standing.`);
    const { to, meantFor, less } = takes(b, me, target.characterId, used, how);
    return run.land(me, to, used, { meantFor, less, how: weighed });
  };
  let helping: Parameters<typeof castSupport>[0] | null = null;
  switch (action.type) {
    case "strike":
      part.hits = [aim(action.on)];
      break;
    case "ability": {
      const ability = me.abilities.find((a) => a.id === action.abilityId && isMove(a));
      if (!ability) throw new IllegalMove(`${me.name} does not have that ability.`);
      const problem = whyNotHere(b, me, ability);
      if (problem) throw new IllegalMove(`${me.name} cannot use ${ability.name} now. ${problem}.`);
      [used, move] = [ability, ability.name];
      part.energySpent = energyCost(ability, me.weaknesses);
      if (isSupport(ability)) {
        const side = sideOf(b, me.side);
        helping = { caster: me, a: ability, side, on: chosen(me, ability, side, action.on ?? []), late: (m) => (m.characterId !== id && (m as Corner).moved < s.round ? 1 : 0) };
      } else if (sweeps(b, me, ability)) {
        part.hits = standing(b, across(me.side)).map((f) => run.land(me, f, ability, { wide: true, how: weighed }));
      } else {
        part.hits = [aim(action.on?.[0] ?? standing(b, across(me.side))[0]?.characterId)];
        if (ability.extra === "draining") {
          part.healed = give(me, part.hits[0].damage * RULES.drainHeals).healed;
          run.credit(id, part.healed);
        }
      }
      me.energy -= part.energySpent;
      break;
    }
    case "defend":
      move = "Defend";
      me.defending = true;
      part.energyRestored = defendRestores(me);
      me.energy += part.energyRestored;
      break;
    case "prepare": {
      const no = whyNoPlan(me, foes);
      if (no) throw new IllegalMove(`${me.name} cannot prepare now. ${no}.`);
      move = "Prepare";
      prepare(me);
      break;
    }
    case "cover": {
      const on = standing(b, me.side).find((f) => f.characterId === action.on && f !== me);
      if (!on) throw new IllegalMove("Choose somebody else on your side who is still standing.");
      if (on.covering === id) throw new IllegalMove(`${on.name} is covering you already.`);
      if (b.fighters.some((f) => f.covering === on.characterId)) throw new IllegalMove(`Somebody is covering ${on.name} already.`);
      if (has(me.statuses, "restrained")) throw new IllegalMove(`${me.name} cannot step in while restrained.`);
      move = "Cover";
      me.covering = on.characterId;
      me.defending = true;
      part.on = shot(on, on.hp);
      break;
    }
    case "item": {
      const on = standing(b, me.side).find((f) => f.characterId === (action.on ?? id));
      if (!on) throw new IllegalMove("Choose somebody on your side who is still standing.");
      if (on.hp >= on.maxHp) throw new IllegalMove(`${on.name} is already at full HP.`);
      if (has(on.statuses, "cursed")) throw new IllegalMove(`${on.name} is cursed, so nothing heals them now.`);
      move = action.name;
      const was = on.hp;
      part.healed = give(on, action.heal).healed;
      run.credit(id, part.healed);
      part.on = shot(on, was);
      break;
    }
  }
  if (attacks) unprepare(me);
  finish(me);
  if (used) spend(me, used);
  me.moved = s.round;
  me.missed = 0;
  me.tally.moves += 1;
  // Once their own turn is over, so that what it leaves with them lasts as long as it says.
  if (helping) {
    const { log, haven, watch } = castSupport(helping);
    part.support = log;
    part.healed = log.on.reduce((n, m) => n + m.healed, 0);
    run.credit(id, part.healed);
    // Whoever comes back is on their feet again, and moves from the next round on.
    if (log.kind === "revive") for (const f of helping.on) Object.assign(f, { moved: s.round, missed: 0 });
    if (haven) s.havens[me.side] = haven;
    if (watch) me.watch = watch;
  }
  const actor = shot(me, before);
  run.pass();
  return { battle: b, log: run.log(encounterId, round, { side: me.side, action: action.type, move, actor, ...part }) };
}

/** The clock ran out. Everybody on that side who could have moved only guards, and the third time in a row they are down. */
export function timeUp(from: Skirmish): { battle: Skirmish; events: SkirmishEvent[] } {
  over(from);
  const run = new Run(from);
  const { b, events } = run;
  for (const f of ready(b, b.s.side)) {
    f.missed += 1;
    f.moved = b.s.round;
    f.covering = null;
    if (f.missed >= SKIRMISH.misses) {
      events.push({ type: "left", who: f.name, silent: true });
      run.drop(f);
      continue;
    }
    events.push({ type: "missed", who: f.name });
    f.defending = true;
    f.energy += defendRestores(f);
    finish(f);
  }
  run.pass();
  // The last ones standing were not there either.
  const { outcome } = b.s;
  if (outcome?.winner && standing(b, outcome.winner).every((f) => f.missed > 0)) b.s.outcome = { winner: null, how: "silence" };
  return { battle: b, events };
}

/** Somebody's character leaves play in the middle of it. */
export function takeOut(from: Skirmish, id: string): { battle: Skirmish; events: SkirmishEvent[] } {
  over(from);
  const run = new Run(from);
  const f = run.find(id);
  if (f && f.state !== "OUT") {
    const due = from.s.side === f.side;
    run.drop(f, "OUT");
    run.events.push({ type: "left", who: f.name });
    run.settle();
    if (!run.b.s.outcome && due && ready(run.b, f.side).length === 0) run.pass();
  }
  return { battle: run.b, events: run.events };
}

/** A moderator calls it off. There is no winner. */
export function callOff(from: Skirmish): Skirmish {
  over(from);
  const b = copy(from);
  b.s.outcome = { winner: null, how: "called" };
  return b;
}

/** The post for something that is not a move. */
export function plainLog(encounterId: string, b: Skirmish, action: "start" | "end", events: SkirmishEvent[] = []): SkirmishLog {
  const [lead] = sideOf(b, b.s.outcome?.winner ?? b.s.first);
  return {
    version: 3,
    encounterId,
    names: b.names,
    round: b.s.round,
    side: lead.side,
    action,
    move: action === "start" ? "Skirmish" : "The end",
    actor: shot(lead, lead.hp),
    hits: [],
    on: null,
    healed: 0,
    energySpent: 0,
    energyRestored: 0,
    before: [],
    events,
    outcome: b.s.outcome,
    ...(action === "start" && { teams: { A: sideOf(b, "A").map((f) => f.name), B: sideOf(b, "B").map((f) => f.name) } }),
    ...(b.s.outcome && { summary: summarize(b) }),
  };
}
