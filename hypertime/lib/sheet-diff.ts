import { ATTRIBUTE_KEYS, ATTRIBUTES, pickStats, toAttributeKey, type AttributeKey, type StatBlock } from "./attributes";
import { ABILITY_TYPES, abilityEffect, type AbilityKind } from "./ability-text";
import { readResistances, readWeaknesses, weaknessKey, type DamageType, type ExtraKey, type Origin, type Weakness } from "./powers";
import { isRestraint, type Restraint } from "./scale/rules";
import { readMove, type ReachKey, type SupportFields, type SupportKind, type TwistKey } from "./support";

export type SheetAbility = { name: string; description: string; type: AbilityKind; attribute: AttributeKey; cost: number; cooldown: number; damageType: DamageType | null; extra: ExtraKey | null; origin: Origin; sources: string[]; support?: SupportKind | null; reach?: ReachKey | null; lasts?: number | null; twist?: TwistKey | null };
/** The free resistance. One bought in the shop is not part of what a moderator reads. */
export type SheetResistance = { type: DamageType; origin: Origin };
export type Sheet = { name: string; alias: string | null; species: string | null; backstory: string; stats: StatBlock; abilities: SheetAbility[]; weaknesses: Weakness[]; resistance: SheetResistance | null; /** Null on sheets from before there were scales. */ scale: number | null; restraint: Restraint | null };

type Source = Pick<Sheet, "name" | "alias" | "species" | "backstory"> & { stats: (StatBlock & { scale: number }) | null; restraint: string | null; abilities: (Pick<SheetAbility, "name" | "description" | "type" | "cost" | "cooldown"> & { attribute: string; damageType: string | null; extra: string | null; origin: string; sources: string[] } & SupportFields)[]; weaknesses: unknown; resistances: unknown };

export function toSheet(c: Source): Sheet {
  if (!c.stats) throw new Error(`${c.name} has no stats.`);
  const free = readResistances(c.resistances).find((r) => r.from === "sheet");
  return {
    name: c.name,
    alias: c.alias,
    species: c.species,
    backstory: c.backstory,
    stats: pickStats(c.stats),
    abilities: c.abilities.map((a) => ({ name: a.name, description: a.description, type: a.type, attribute: toAttributeKey(a.attribute), cost: a.cost, cooldown: a.cooldown, ...readMove(a) })),
    weaknesses: readWeaknesses(c.weaknesses),
    resistance: free ? { type: free.type, origin: free.origin } : null,
    scale: c.stats.scale,
    restraint: isRestraint(c.restraint) ? c.restraint : null,
  };
}

/** A sheet as it was saved at its last review. Ones from before there were damage types are filled in. */
export function savedSheet(value: unknown): Sheet | null {
  const sheet = value as Sheet | null;
  if (!sheet) return null;
  return { ...sheet, weaknesses: sheet.weaknesses ?? [], resistance: sheet.resistance ?? null, scale: sheet.scale ?? null, restraint: sheet.restraint ?? null, abilities: sheet.abilities.map((a) => ({ ...a, damageType: a.damageType ?? null, extra: a.extra ?? null, origin: a.origin ?? "innate", sources: a.sources ?? [] })) };
}

export type SheetDiff = {
  /** False the first time a sheet is reviewed: there is nothing to compare it with. */
  resubmitted: boolean;
  text: { label: string; before: string; after: string }[];
  backstoryChanged: boolean;
  stats: { key: AttributeKey; label: string; before: number; after: number }[];
  abilities: { change: "added" | "removed" | "changed" | "same"; now: SheetAbility | null; was: SheetAbility | null; key: string }[];
  weaknessesChanged: boolean;
  resistanceChanged: boolean;
  /** What it was, if it is something else now. */
  scaleFrom: number | null;
  restraintFrom: Restraint | null;
};

const same = (a: SheetAbility, b: SheetAbility) => a.name === b.name && a.description === b.description && a.type === b.type && a.attribute === b.attribute && a.cost === b.cost && a.cooldown === b.cooldown && a.damageType === b.damageType && a.extra === b.extra && a.origin === b.origin && a.sources.join() === b.sources.join() && (["support", "reach", "lasts", "twist"] as const).every((k) => (a[k] ?? null) === (b[k] ?? null));

export function diffSheet(before: Sheet | null, after: Sheet): SheetDiff {
  const old = before ?? after;
  const text = (["name", "alias", "species"] as const)
    .filter((k) => (old[k] ?? "") !== (after[k] ?? ""))
    .map((k) => ({ label: { name: "Name", alias: "Alias", species: "Species" }[k], before: old[k] ?? "", after: after[k] ?? "" }));

  // Abilities have no stable id across edits, so match them by name, then by type for a rename.
  const left = before ? [...before.abilities] : [];
  const take = (match: (a: SheetAbility) => boolean) => {
    const i = left.findIndex(match);
    return i < 0 ? null : left.splice(i, 1)[0];
  };
  const named = after.abilities.map((now) => ({ now, was: take((a) => a.name.toLowerCase() === now.name.toLowerCase()) }));
  const abilities: SheetDiff["abilities"] = named.map(({ now, was }, i) => {
    const match = was ?? (before ? take((a) => a.type === now.type) : null);
    const change = !before ? "same" : !match ? "added" : same(match, now) ? "same" : "changed";
    return { change, now, was: match, key: `now-${i}` };
  });
  left.forEach((was, i) => abilities.push({ change: "removed", now: null, was, key: `was-${i}` }));

  return {
    resubmitted: Boolean(before),
    text,
    backstoryChanged: old.backstory !== after.backstory,
    stats: ATTRIBUTE_KEYS.map((key) => ({ key, label: ATTRIBUTES[key].label, before: old.stats[key], after: after.stats[key] })),
    abilities,
    weaknessesChanged: JSON.stringify(old.weaknesses) !== JSON.stringify(after.weaknesses) && (weaknessKey(old.weaknesses) !== weaknessKey(after.weaknesses) || old.weaknesses.some((w) => !after.weaknesses.some((x) => x.why === w.why))),
    resistanceChanged: old.resistance?.type !== after.resistance?.type || old.resistance?.origin !== after.resistance?.origin,
    scaleFrom: old.scale !== after.scale ? old.scale : null,
    restraintFrom: old.restraint !== after.restraint ? old.restraint : null,
  };
}

export const describeAbility = (a: SheetAbility) => (a.type === "TRAVEL" ? ABILITY_TYPES.TRAVEL.label : abilityEffect(a));
