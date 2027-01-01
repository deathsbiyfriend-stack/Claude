import type { StatBlock } from "./attributes";
import { castSupport, give, pointless, reachOf, unfocus, whyNoSupport, wound, type Member, type Moving, type SupportLog } from "./mending";
import { afflict, bestow, costsTurn, drawbackOf, extraOf, has, type Immunity, type Resistance, type Status, type StatusKey, type Weakness } from "./powers";
import { RULES } from "./rules";
import { bringLow, defies, prepare, sinksIn, unprepare, use, weigh, whyNoPlan, whyNotHow, type Spent } from "./scale/deeds";
import type { Effort, Restraint } from "./scale/rules";
import { effective, energyCost, isMove, isSupport, resolveAttack, shutDownBy, type AbilitySpec, type AttackLog, type Rank } from "./stats";

export type Fighter = {
  characterId: string;
  name: string;
  stats: StatBlock;
  rank: Rank;
  abilities: AbilitySpec[];
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  defending: boolean;
  cooldowns: Record<string, number>;
  weaknesses: Weakness[];
  resistances: Resistance[];
  immunity: Immunity | null;
  statuses: Status[];
  /** How big they are: see lib/scale. Plain Street when it is missing. */
  scale?: number;
  /** What the staff made of that for this one fight, and why. */
  shift?: number;
  shiftNote?: string | null;
  restraint?: Restraint | null;
  /** What they have left to spend against somebody bigger. Missing until they spend some. */
  leverage?: number;
};

export type CombatAction =
  | { type: "strike" }
  | { type: "ability"; abilityId: string }
  | { type: "defend" }
  | { type: "prepare" }
  | { type: "item"; name: string; heal: number }
  | { type: "yield" };

export type FighterSnapshot = Pick<Fighter, "characterId" | "name" | "hp" | "maxHp" | "energy" | "maxEnergy"> & { hpBefore: number };

/** Something that happened between two moves, without anybody choosing it. */
export type TurnEvent =
  | { type: "status"; who: string; status: StatusKey; /** They had just lost a turn, so it did nothing. */ shrugged?: boolean }
  | { type: "tick"; who: string; status: StatusKey; damage: number; /** What their shield took of it, on top. */ shielded?: number; shieldBy?: string }
  | { type: "regrow"; who: string; healed: number; /** Whoever they have it from. */ by?: string }
  /** A heavy hit ended something they had to concentrate on. */
  | { type: "unfocused"; who: string }
  | { type: "drain"; who: string; energy: number }
  | { type: "lost"; who: string; status: StatusKey }
  | { type: "time" }
  /** From here on, what comes of one of them being bigger. */
  | { type: "tide"; who: string; energy: number }
  | { type: "defied"; who: string }
  | { type: "low"; who: string; by: number; source: string };

export type CombatLog = {
  version: 1;
  encounterId: string;
  round: number;
  action: CombatAction["type"];
  /** Ability or item name, or "Strike". */
  move: string;
  actor: FighterSnapshot;
  target: FighterSnapshot;
  attack: AttackLog | null;
  damage: number;
  healed: number;
  energySpent: number;
  energyRestored: number;
  winnerId: string | null;
  winnerName: string | null;
  /** Both missing on turns from before there were statuses. */
  events?: TurnEvent[];
  /** Whoever was hit lost their turn, so the same fighter moves again. */
  again?: boolean;
  /** How much of the damage a shield took, and how much came back to whoever was hit. Only there when it happened. */
  shielded?: number;
  returned?: number;
  support?: SupportLog;
  /** What they spent on this move. */
  spent?: Spent;
};

/** Thrown for moves the rules do not allow. The message is shown to the player as it is. */
export class IllegalMove extends Error {}

export function whoGoesFirst(challenger: Fighter, challenged: Fighter): Fighter {
  const a = effective(challenger.stats, "speed", challenger.abilities);
  const b = effective(challenged.stats, "speed", challenged.abilities);
  return a > b ? challenger : challenged; // a tie goes to whoever was challenged
}

/** Energy a fighter gets back by defending now. */
export const defendRestores = (f: Pick<Fighter, "energy" | "maxEnergy"> & { statuses?: Status[] }) =>
  Math.min(f.maxEnergy - f.energy, Math.ceil(f.maxEnergy * RULES.defendRestore * (has(f.statuses, "poisoned") ? RULES.poisonedRestore : 1)));

/** A cooldown this long never runs out: an ultimate comes once in a fight. */
export const SPENT = 999;

/** Why somebody cannot use an ability this turn, in a few words, or null when they can. */
export function whyNot(f: Fighter, ability: AbilitySpec): string | null {
  const wait = f.cooldowns[ability.id] ?? 0;
  const cost = energyCost(ability, f.weaknesses);
  if (wait > RULES.maxRounds) return "Used up for this fight";
  if (wait > 0) return `Ready in ${wait} ${wait === 1 ? "turn" : "turns"}`;
  if (ability.origin === "gear" && has(f.statuses, "suppressed")) return "Switched off this turn";
  if (ability.extra === "precise" && has(f.statuses, "blinded")) return "Cannot aim while blinded";
  if (ability.damageType === "sonic" && has(f.statuses, "deafened")) return "Cannot use sound while deafened";
  return cost > f.energy ? `Needs ${cost} energy` : null;
}

/** What a turn starts with, before anybody chooses: statuses hurt, and a power that drains takes its share. */
export function begin(f: Fighter, events: TurnEvent[]) {
  const regrow = f.statuses.find((s) => s.key === "regenerating");
  if (regrow?.heal) {
    const { healed } = give(f, regrow.heal);
    if (healed > 0) events.push({ type: "regrow", who: f.name, healed, by: regrow.by });
  }
  for (const s of f.statuses) {
    if (!s.tick || f.hp === 0) continue;
    const { lost, shielded, shieldBy } = wound(f, s.tick, false);
    events.push({ type: "tick", who: f.name, status: s.key, damage: lost, ...(shielded > 0 && { shielded, shieldBy }) });
  }
  if (f.hp > 0 && drawbackOf(f.weaknesses) === "drain" && f.energy > 0) {
    const energy = Math.min(f.energy, Math.ceil(f.maxEnergy * RULES.drainPerTurn));
    f.energy -= energy;
    events.push({ type: "drain", who: f.name, energy });
  }
}

/** The end of somebody's turn: their statuses and cooldowns are one turn closer to over. */
export function finish(f: Fighter) {
  f.statuses = f.statuses.map((s) => ({ ...s, turns: s.turns - 1 })).filter((s) => s.turns > 0);
  for (const [id, turns] of Object.entries(f.cooldowns)) {
    if (turns >= SPENT) continue;
    if (turns <= 1) delete f.cooldowns[id];
    else f.cooldowns[id] = turns - 1;
  }
}

/** The wait that using an ability brings, for itself and, with some people, for everything else. */
export function spend(f: Fighter, ability: AbilitySpec) {
  if (ability.extra === "ultimate") f.cooldowns[ability.id] = SPENT;
  else if (ability.cooldown > 0) f.cooldowns[ability.id] = ability.cooldown;
  if (drawbackOf(f.weaknesses) === "recharge") for (const a of f.abilities) if (isMove(a)) f.cooldowns[a.id] = Math.max(1, f.cooldowns[a.id] ?? 0);
}

/** The people a support move was aimed at, checked. */
export function chosen<M extends Member>(caster: M, a: Moving, side: M[], ids: string[]): M[] {
  const { always, choose, from } = reachOf(caster, a, side);
  const on = [...new Set(ids)].flatMap((id) => (from as M[]).find((m) => m.characterId === id) ?? []);
  if (choose > 0 && on.length !== choose) throw new IllegalMove(a.support.kind === "revive" ? "Choose somebody on your side who is down." : choose === 1 ? "Choose somebody else on your side who is still standing." : `Choose ${choose} people on your side who are still standing.`);
  const no = on.map((m) => pointless(a, m)).find(Boolean);
  if (no && on.length === 1 && always.length === 0) throw new IllegalMove(`That would do nothing for ${on[0].name}. ${no}.`);
  return on;
}

/** Alone in a duel, a sanctuary is somewhere to catch your breath, and there is nobody to choose. */
function alone(actor: Fighter, ability: Moving): SupportLog {
  const { log, haven } = castSupport({ caster: actor, a: ability, side: [actor as Member], on: [] });
  if (haven) actor.statuses = bestow(actor.statuses, { key: "regenerating", turns: haven.turns, heal: haven.heal, by: actor.characterId, ...(haven.focused && { focused: true }) });
  return log;
}
/** Why somebody cannot use one of their moves in a duel now, or null. */
export const whyNotAlone = (f: Fighter, ability: AbilitySpec) => whyNot(f, ability) ?? (isSupport(ability) ? whyNoSupport(f, ability, [f]) : null);

export function takeTurn(
  encounterId: string,
  round: number,
  actorIn: Fighter,
  targetIn: Fighter,
  action: CombatAction,
  how: Effort = {},
): { actor: Fighter; target: Fighter; log: CombatLog } {
  // Guard lasts until your own next turn, so acting drops it.
  const actor: Fighter = { ...actorIn, cooldowns: { ...actorIn.cooldowns }, defending: false };
  const target: Fighter = { ...targetIn, cooldowns: { ...targetIn.cooldowns } };
  const events: TurnEvent[] = [];

  let attack: AttackLog | null = null;
  let support: SupportLog | null = null;
  let damage = 0;
  let healed = 0;
  let energySpent = 0;
  let energyRestored = 0;
  let move = "Strike";
  let usedAbility: AbilitySpec | null = null;
  let winner: Fighter | null = null;

  const ability = action.type === "ability" ? actor.abilities.find((a) => a.id === action.abilityId && isMove(a)) : undefined;
  const attacks = action.type === "strike" || Boolean(ability && !isSupport(ability));
  const wrong = action.type === "yield" ? null : whyNotHow(actor, [target], how, { attack: attacks, target });
  if (wrong) throw new IllegalMove(`${wrong}.`);
  const weighed = weigh(actor, how);
  const spent = action.type === "yield" ? null : use(actor, how, events);

  switch (action.type) {
    case "strike": {
      ({ damage, log: attack } = resolveAttack(actor, target, undefined, RULES, {}, weighed));
      break;
    }
    case "ability": {
      if (!ability) throw new IllegalMove(`${actor.name} does not have that ability.`);
      const problem = whyNotAlone(actor, ability);
      if (problem) throw new IllegalMove(`${actor.name} cannot use ${ability.name} now. ${problem}.`);
      move = ability.name;
      usedAbility = ability;
      energySpent = energyCost(ability, actor.weaknesses);
      actor.energy -= energySpent;
      if (!isSupport(ability)) ({ damage, log: attack } = resolveAttack(actor, target, ability, RULES, {}, weighed));
      break;
    }
    case "defend": {
      move = "Defend";
      actor.defending = true;
      energyRestored = defendRestores(actor);
      actor.energy += energyRestored;
      break;
    }
    case "prepare": {
      const no = whyNoPlan(actor, [target]);
      if (no) throw new IllegalMove(`${actor.name} cannot prepare now. ${no}.`);
      move = "Prepare";
      prepare(actor);
      break;
    }
    case "item": {
      if (actor.hp >= actor.maxHp) throw new IllegalMove(`${actor.name} is already at full HP.`);
      if (has(actor.statuses, "cursed")) throw new IllegalMove(`${actor.name} is cursed, so nothing heals them now.`);
      move = action.name;
      healed = give(actor, action.heal).healed;
      break;
    }
    case "yield": {
      move = "Yield";
      winner = target;
      break;
    }
  }

  // Nothing stands between the gambit and whoever it is for.
  const hit = attack ? wound(target, damage, true, how.leverage === "gambit") : { lost: 0, shielded: 0, returned: 0 };
  if (attack) {
    unprepare(actor);
    bringLow(target, attack, [actor], events);
  }
  if (target.hp === 0 && !defies(target, [actor], events)) winner = actor;
  else if (attack && unfocus(target, hit.lost, [target])) events.push({ type: "unfocused", who: target.name });

  // Every other ability gets one turn closer. A cooldown of 2 sits out the next two turns.
  finish(actor);
  if (usedAbility) {
    spend(actor, usedAbility);
    if (usedAbility.extra === "draining" && damage > 0) healed = give(actor, damage * RULES.drainHeals).healed;
    if (isSupport(usedAbility)) {
      // After the turn's own bookkeeping, so that what it leaves lasts as long as it says.
      support = alone(actor, usedAbility);
      healed = support.on.reduce((n, m) => n + m.healed, 0);
    }
  }

  // What the hit leaves behind, then the start of the other one's turn. One that is lost comes straight back.
  let again = false;
  if (usedAbility && damage > 0 && !winner && sinksIn(attack)) {
    if (shutDownBy(target, usedAbility.sources)) target.statuses = afflict(target.statuses, "suppressed", damage);
    const key = extraOf(usedAbility.extra)?.leaves;
    if (key) {
      const after = afflict(target.statuses, key, damage);
      events.push({ type: "status", who: target.name, status: key, ...(after === target.statuses && { shrugged: true }) });
      target.statuses = after;
    }
  }
  if (!winner) {
    begin(target, events);
    if (target.hp === 0 && !defies(target, [actor], events)) winner = actor;
    const lost = target.statuses.find((s) => costsTurn(s.key) && s.fresh);
    if (!winner && lost) {
      again = true;
      target.defending = false;
      target.statuses = target.statuses.map((s) => ({ ...s, fresh: undefined }));
      events.push({ type: "lost", who: target.name, status: lost.key });
      finish(target);
      begin(actor, events);
      if (actor.hp === 0 && !defies(actor, [target], events)) winner = target;
    }
  }

  const snapshot = (now: Fighter, before: Fighter): FighterSnapshot => ({
    characterId: now.characterId,
    name: now.name,
    hp: now.hp,
    maxHp: now.maxHp,
    energy: now.energy,
    maxEnergy: now.maxEnergy,
    hpBefore: before.hp,
  });

  return {
    actor,
    target,
    log: {
      version: 1,
      encounterId,
      round,
      action: action.type,
      move,
      actor: snapshot(actor, actorIn),
      target: snapshot(target, targetIn),
      attack,
      damage,
      healed,
      energySpent,
      energyRestored,
      winnerId: winner?.characterId ?? null,
      winnerName: winner?.name ?? null,
      events,
      again: again && !winner,
      ...(hit.shielded > 0 && { shielded: hit.shielded }),
      ...(hit.returned > 0 && { returned: hit.returned }),
      ...(support && { support }),
      ...(spent && { spent }),
    },
  };
}

/** Ends a fight that has run out of rounds, for whoever has more of their HP left. An exact tie has no winner. */
export function callTime(turn: ReturnType<typeof takeTurn>): CombatLog {
  const { actor, target, log } = turn;
  const lead = actor.hp * target.maxHp - target.hp * actor.maxHp;
  const winner = lead === 0 ? null : lead > 0 ? actor : target;
  return { ...log, again: false, events: [...(log.events ?? []), { type: "time" }], winnerId: winner?.characterId ?? null, winnerName: winner?.name ?? null };
}
