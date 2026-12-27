import { ATTRIBUTES, type AttributeKey } from "./attributes";
import { DAMAGE, extraOf, type DamageType, type ExtraKey, type Origin } from "./powers";
import { RULES } from "./rules";
import { abilityPower, energyCost } from "./stats";

export const ABILITY_TYPES = {
  ACTIVE: { label: "Active", plural: "attacks", does: "An attack you choose on your turn." },
  PASSIVE: { label: "Passive", plural: "passive abilities", does: `Always on. Adds ${RULES.passiveBonus} to one attribute in a fight.` },
  TRAVEL: { label: "Travel", plural: "ways to travel", does: "How they get around. For the story, with no effect on fights." },
} as const;
export type AbilityKind = keyof typeof ABILITY_TYPES;

type Make = { damageType?: DamageType | null; extra?: ExtraKey | null; origin?: Origin; sources?: string[] };

/** What an ability does in a fight, in one line. */
export function abilityEffect(a: { type: AbilityKind; attribute: AttributeKey; cost: number; cooldown: number } & Make): string {
  if (a.type === "TRAVEL") return "Travel";
  const attribute = ATTRIBUTES[a.attribute].label;
  if (a.type === "PASSIVE") return `Passive, +${RULES.passiveBonus} ${attribute}`;
  const wait = a.extra === "ultimate" ? "once in a fight" : a.cooldown === 0 ? "no cooldown" : `${a.cooldown} turn cooldown`;
  return `${a.damageType ? `${DAMAGE[a.damageType].label}. ` : ""}Hits with ${attribute} + ${abilityPower(a)} power. ${energyCost(a)} energy, ${wait}`;
}

/** Several short facts in a row, each closed with one full stop however it came. */
export const sentences = (parts: string[]) => parts.map((p) => p.replace(/\.$/, "")).join(". ");

/** The rest of it, where there is any: the extra, what it is made of, and whether it can be switched off. */
export function abilityNotes(a: { type: AbilityKind } & Make): string[] {
  if (a.type !== "ACTIVE") return [];
  const extra = extraOf(a.extra);
  return [extra && `${extra.label}. ${extra.does}`, a.sources?.length && `Made of ${a.sources.join(" and ")}`, a.origin === "gear" && "From gear, so it can be switched off"].filter((x): x is string => Boolean(x));
}
