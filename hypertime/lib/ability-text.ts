import { ATTRIBUTES, type AttributeKey } from "./attributes";
import { RULES } from "./rules";
import { abilityPower } from "./stats";

export const ABILITY_TYPES = {
  ACTIVE: { label: "Active", max: RULES.maxActive, does: "An attack you choose on your turn." },
  PASSIVE: { label: "Passive", max: RULES.maxPassive, does: `Always on. Adds ${RULES.passiveBonus} to one attribute in a fight.` },
  TRAVEL: { label: "Travel", max: RULES.maxTravel, does: "How they get around. For the story, with no effect on fights." },
} as const;
export type AbilityKind = keyof typeof ABILITY_TYPES;

/** What an ability does in a fight, in one line. */
export function abilityEffect(a: { type: AbilityKind; attribute: AttributeKey; cost: number; cooldown: number }): string {
  if (a.type === "TRAVEL") return "Travel";
  const attribute = ATTRIBUTES[a.attribute].label;
  if (a.type === "PASSIVE") return `Passive, +${RULES.passiveBonus} ${attribute}`;
  const wait = a.cooldown === 0 ? "no cooldown" : `${a.cooldown} turn cooldown`;
  return `Hits with ${attribute} + ${abilityPower(a)} power. ${a.cost} energy, ${wait}`;
}
