import type { StatBlock } from "./attributes";
import { afflict, costsTurn, drawbackOf, extraOf, has, type Immunity, type Resistance, type Status, type StatusKey, type Weakness } from "./powers";
import { RULES } from "./rules";
import { effective, energyCost, resolveAttack, shutDownBy, type AbilitySpec, type AttackLog, type Rank } from "./stats";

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
};

export type CombatAction =
  | { type: "strike" }
  | { type: "ability"; abilityId: string }
  | { type: "defend" }
  | { type: "item"; name: string; heal: number }
  | { type: "yield" };

export type FighterSnapshot = Pick<Fighter, "characterId" | "name" | "hp" | "maxHp" | "energy" | "maxEnergy"> & { hpBefore: number };

/** Something that happened between two moves, without anybody choosing it. */
export type TurnEvent =
  | { type: "status"; who: string; status: StatusKey; /** They had just lost a turn, so it did nothing. */ shrugged?: boolean }
  | { type: "tick"; who: string; status: StatusKey; damage: number }
  | { type: "drain"; who: string; energy: number }
  | { type: "lost"; who: string; status: StatusKey }
  | { type: "time" };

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
  for (const s of f.statuses) {
    if (!s.tick || f.hp === 0) continue;
    const damage = Math.min(f.hp, s.tick);
    f.hp -= damage;
    events.push({ type: "tick", who: f.name, status: s.key, damage });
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

export function takeTurn(
  encounterId: string,
  round: number,
  actorIn: Fighter,
  targetIn: Fighter,
  action: CombatAction,
): { actor: Fighter; target: Fighter; log: CombatLog } {
  // Guard lasts until your own next turn, so acting drops it.
  const actor: Fighter = { ...actorIn, cooldowns: { ...actorIn.cooldowns }, defending: false };
  const target: Fighter = { ...targetIn, cooldowns: { ...targetIn.cooldowns } };
  const events: TurnEvent[] = [];

  let attack: AttackLog | null = null;
  let damage = 0;
  let healed = 0;
  let energySpent = 0;
  let energyRestored = 0;
  let move = "Strike";
  let usedAbility: AbilitySpec | null = null;
  let winner: Fighter | null = null;

  switch (action.type) {
    case "strike": {
      ({ damage, log: attack } = resolveAttack(actor, target));
      break;
    }
    case "ability": {
      const ability = actor.abilities.find((a) => a.id === action.abilityId && a.type === "ACTIVE");
      if (!ability) throw new IllegalMove(`${actor.name} does not have that ability.`);
      const problem = whyNot(actor, ability);
      if (problem) throw new IllegalMove(`${actor.name} cannot use ${ability.name} now. ${problem}.`);
      move = ability.name;
      usedAbility = ability;
      energySpent = energyCost(ability, actor.weaknesses);
      actor.energy -= energySpent;
      ({ damage, log: attack } = resolveAttack(actor, target, ability));
      break;
    }
    case "defend": {
      move = "Defend";
      actor.defending = true;
      energyRestored = defendRestores(actor);
      actor.energy += energyRestored;
      break;
    }
    case "item": {
      if (actor.hp >= actor.maxHp) throw new IllegalMove(`${actor.name} is already at full HP.`);
      move = action.name;
      healed = Math.min(actor.maxHp - actor.hp, action.heal);
      actor.hp += healed;
      break;
    }
    case "yield": {
      move = "Yield";
      winner = target;
      break;
    }
  }

  target.hp = Math.max(0, target.hp - damage);
  if (target.hp === 0) winner = actor;

  // Every other ability gets one turn closer. A cooldown of 2 sits out the next two turns.
  finish(actor);
  if (usedAbility) {
    if (usedAbility.extra === "ultimate") actor.cooldowns[usedAbility.id] = SPENT;
    else if (usedAbility.cooldown > 0) actor.cooldowns[usedAbility.id] = usedAbility.cooldown;
    if (drawbackOf(actor.weaknesses) === "recharge") for (const a of actor.abilities) if (a.type === "ACTIVE") actor.cooldowns[a.id] = Math.max(1, actor.cooldowns[a.id] ?? 0);
    if (usedAbility.extra === "draining" && damage > 0) {
      healed = Math.min(actor.maxHp - actor.hp, Math.floor(damage * RULES.drainHeals));
      actor.hp += healed;
    }
  }

  // What the hit leaves behind, then the start of the other one's turn. One that is lost comes straight back.
  let again = false;
  if (usedAbility && damage > 0 && !winner) {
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
    if (target.hp === 0) winner = actor;
    const lost = target.statuses.find((s) => costsTurn(s.key) && s.fresh);
    if (!winner && lost) {
      again = true;
      target.defending = false;
      target.statuses = target.statuses.map((s) => ({ ...s, fresh: undefined }));
      events.push({ type: "lost", who: target.name, status: lost.key });
      finish(target);
      begin(actor, events);
      if (actor.hp === 0) winner = target;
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
