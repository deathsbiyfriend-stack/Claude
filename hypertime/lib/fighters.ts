import { ApiError } from "./api";
import { pickStats, toAttributeKey } from "./attributes";
import type { Fighter } from "./combat-engine";
import type { Tx } from "./db";
import { calledBy } from "./cards/view";
import { powersOf, readMake, readStatuses } from "./powers";
import { isRestraint } from "./scale/rules";
import { getRank, type AbilitySpec, type Rank } from "./stats";
import { readSupport } from "./support";
import type { Prisma } from "../generated/prisma/client";

/** Between the database and the fight rules, for every kind of fight. */
export const fighterInclude = { character: { include: { stats: true, abilities: true, immunities: { where: { status: "ACTIVE" } }, user: { select: { id: true, username: true } } } } } satisfies Prisma.CombatantInclude;
/**
 * A fight that keeps this character busy, so that nobody changes their sheet or gives them up in the middle of it. Whoever
 * has left a boss fight or given up in a skirmish is free again, even while the others go on.
 */
export const busyWith = (characterId: string, status: ("ACTIVE" | "CHALLENGED")[] = ["ACTIVE", "CHALLENGED"]) =>
  ({ encounter: { status: { in: status }, NOT: { OR: [{ boss: { roster: { some: { characterId, status: "OUT" } } } }, { skirmish: { seats: { some: { characterId, status: "OUT" } } } }] } } }) satisfies Prisma.CombatantWhereInput;
export type CombatantRow = Prisma.CombatantGetPayload<{ include: typeof fighterInclude }>;

type AbilityRow = { id: string; name: string; type: AbilitySpec["type"]; attribute: string; cost: number; cooldown: number; damageType: string | null; extra: string | null; origin: string; sources: string[]; support?: string | null; reach?: string | null; lasts?: number | null; twist?: string | null };
export const toAbilitySpecs = (abilities: AbilityRow[]): AbilitySpec[] =>
  abilities.map((a) => ({ id: a.id, name: a.name, type: a.type, attribute: toAttributeKey(a.attribute), cost: a.cost, cooldown: a.cooldown, ...readMake(a), support: a.type === "SUPPORT" ? readSupport(a) : null }));

export function toFighter(row: CombatantRow, ranks: Rank[]): Fighter {
  const { character } = row;
  if (!character.stats) throw new ApiError(409, `${character.name} has no stats.`);
  return {
    characterId: character.id,
    name: calledBy(character),
    stats: pickStats(character.stats),
    rank: getRank(character.stats.total, ranks),
    abilities: toAbilitySpecs(character.abilities),
    hp: row.hp,
    maxHp: row.maxHp,
    energy: row.energy,
    maxEnergy: row.maxEnergy,
    defending: row.defending,
    cooldowns: row.cooldowns as Record<string, number>,
    statuses: readStatuses(row.statuses),
    scale: row.scale ?? undefined,
    shift: row.shift,
    shiftNote: row.shiftNote,
    restraint: isRestraint(character.restraint) ? character.restraint : null,
    leverage: row.leverage ?? undefined,
    ...powersOf(character),
  };
}

/** What a fighter is after a move, for their row. */
export const fighterData = (f: Fighter) => ({ hp: f.hp, maxHp: f.maxHp, energy: f.energy, defending: f.defending, cooldowns: f.cooldowns, statuses: f.statuses, leverage: f.leverage ?? null }) satisfies Prisma.CombatantUpdateInput;

/** Takes a health pack out of somebody's bag. Inside a transaction, so that a move the rules refuse puts it back. */
export async function takeItem(tx: Tx, userId: string, itemId: string): Promise<{ type: "item"; name: string; heal: number }> {
  const held = await tx.inventory.findUnique({ where: { userId_itemId: { userId, itemId } }, include: { item: true } });
  if (!held || held.quantity < 1 || held.item.type !== "CONSUMABLE") throw new ApiError(409, "You do not have that item.");
  // Checked again while taking it: it may be on its way back to the shop at this very moment.
  const { count } = await tx.inventory.updateMany({ where: { id: held.id, quantity: { gte: 1 } }, data: { quantity: { decrement: 1 } } });
  if (count === 0) throw new ApiError(409, "You do not have that item.");
  await tx.inventory.deleteMany({ where: { id: held.id, quantity: { lte: 0 } } });
  return { type: "item", name: held.item.name, heal: held.item.value };
}
