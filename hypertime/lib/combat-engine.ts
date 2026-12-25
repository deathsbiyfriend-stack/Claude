import type { StatBlock } from "./attributes";
import { RULES } from "./rules";
import { effective, resolveAttack, type AbilitySpec, type AttackLog, type Rank } from "./stats";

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
};

export type CombatAction =
  | { type: "strike" }
  | { type: "ability"; abilityId: string }
  | { type: "defend" }
  | { type: "item"; name: string; heal: number }
  | { type: "yield" };

export type FighterSnapshot = Pick<Fighter, "characterId" | "name" | "hp" | "maxHp" | "energy" | "maxEnergy"> & { hpBefore: number };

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
};

/** Thrown for moves the rules do not allow. The message is shown to the player as it is. */
export class IllegalMove extends Error {}

export function whoGoesFirst(challenger: Fighter, challenged: Fighter): Fighter {
  const a = effective(challenger.stats, "speed", challenger.abilities);
  const b = effective(challenged.stats, "speed", challenged.abilities);
  return a > b ? challenger : challenged; // a tie goes to whoever was challenged
}

/** Energy a fighter gets back by defending now. */
export const defendRestores = (f: Pick<Fighter, "energy" | "maxEnergy">) => Math.min(f.maxEnergy - f.energy, Math.ceil(f.maxEnergy * RULES.defendRestore));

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
      const wait = actor.cooldowns[ability.id] ?? 0;
      if (wait > 0) throw new IllegalMove(`${ability.name} is cooling down for ${wait} more ${wait === 1 ? "turn" : "turns"}.`);
      if (ability.cost > actor.energy) throw new IllegalMove(`${ability.name} costs ${ability.cost} energy and ${actor.name} has ${actor.energy}.`);
      move = ability.name;
      usedAbility = ability;
      energySpent = ability.cost;
      actor.energy -= ability.cost;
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
  for (const [id, turns] of Object.entries(actor.cooldowns)) {
    if (turns <= 1) delete actor.cooldowns[id];
    else actor.cooldowns[id] = turns - 1;
  }
  if (usedAbility && usedAbility.cooldown > 0) actor.cooldowns[usedAbility.id] = usedAbility.cooldown;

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
    },
  };
}
