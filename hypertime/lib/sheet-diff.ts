import { ATTRIBUTE_KEYS, ATTRIBUTES, pickStats, toAttributeKey, type AttributeKey, type StatBlock } from "./attributes";
import { ABILITY_TYPES, abilityEffect, type AbilityKind } from "./ability-text";

export type SheetAbility = { name: string; description: string; type: AbilityKind; attribute: AttributeKey; cost: number; cooldown: number };
export type Sheet = { name: string; alias: string | null; species: string | null; backstory: string; stats: StatBlock; abilities: SheetAbility[] };

type Source = Omit<Sheet, "stats" | "abilities"> & { stats: StatBlock | null; abilities: (Omit<SheetAbility, "attribute"> & { attribute: string })[] };

export function toSheet(c: Source): Sheet {
  if (!c.stats) throw new Error(`${c.name} has no stats.`);
  return {
    name: c.name,
    alias: c.alias,
    species: c.species,
    backstory: c.backstory,
    stats: pickStats(c.stats),
    abilities: c.abilities.map((a) => ({ name: a.name, description: a.description, type: a.type, attribute: toAttributeKey(a.attribute), cost: a.cost, cooldown: a.cooldown })),
  };
}

export type SheetDiff = {
  /** False the first time a sheet is reviewed: there is nothing to compare it with. */
  resubmitted: boolean;
  text: { label: string; before: string; after: string }[];
  backstoryChanged: boolean;
  stats: { key: AttributeKey; label: string; before: number; after: number }[];
  abilities: { change: "added" | "removed" | "changed" | "same"; now: SheetAbility | null; was: SheetAbility | null; key: string }[];
};

const same = (a: SheetAbility, b: SheetAbility) => a.name === b.name && a.description === b.description && a.type === b.type && a.attribute === b.attribute && a.cost === b.cost && a.cooldown === b.cooldown;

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
  };
}

export const describeAbility = (a: SheetAbility) => (a.type === "TRAVEL" ? ABILITY_TYPES.TRAVEL.label : abilityEffect(a));
