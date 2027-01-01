import { ATTRIBUTES, type AttributeKey } from "./attributes";
import { DAMAGE, extraOf, type DamageType, type ExtraKey, type Origin } from "./powers";
import { RULES } from "./rules";
import { abilityPower, energyCost, type Slot } from "./stats";
import { cleanses, kindOf, REACH, readSupport, shareOf, TWISTS, type Support, type SupportFields } from "./support";

export const ABILITY_TYPES = {
  ACTIVE: { label: "Active", plural: "attacks", does: "An attack you choose on your turn." },
  SUPPORT: { label: "Support", plural: "support moves", does: "A move that heals, shields or protects somebody. It takes a place that an attack could have had." },
  PASSIVE: { label: "Passive", plural: "passive abilities", does: `Always on. Adds ${RULES.passiveBonus} to one attribute in a fight.` },
  TRAVEL: { label: "Travel", plural: "ways to travel", does: "How they get around. For the story, with no effect on fights." },
} as const;
export type AbilityKind = keyof typeof ABILITY_TYPES;
/** What fills a place on a sheet. Attacks and support moves share theirs, so both are named when both are there. */
export const slotName = (slot: Slot, abilities: { type: AbilityKind }[]) => (slot === "ACTIVE" && abilities.some((a) => a.type === "SUPPORT") ? "attacks and support moves together" : ABILITY_TYPES[slot].plural);

type Make = { damageType?: DamageType | null; extra?: ExtraKey | null; origin?: Origin; sources?: string[] } & SupportFields;

const percent = (share: number) => `${Math.round(share * 100)}%`;
/** What a support move does, in the same kind of sentence as an attack has. */
function supportEffect(s: Support, attribute: string, power: number): string {
  const kind = kindOf(s.kind);
  const who = REACH[s.reach].for;
  const sum = `${attribute} + ${power} power`;
  const part = percent(shareOf(s.kind, s.lasts) * (kind.reach.length > 1 ? REACH[s.reach].share : 1));
  const turns = s.lasts === 1 ? "one turn" : `${s.lasts} turns`;
  switch (s.kind) {
    case "mend":
      return `Heals ${who} for ${part} of ${sum}`;
    case "regrow":
      return `Heals ${who} for ${part} of ${sum}, every turn for ${turns}`;
    case "shield":
      return `Shields ${who} against ${part} of ${sum} in damage, for ${turns}`;
    case "cleanse": {
      const n = cleanses(power, s.twist);
      return `Takes ${s.twist === "thorough" ? "everything bad" : n === 1 ? "one bad thing" : `up to ${n} bad things`} off ${who}`;
    }
    case "absorb":
      return `The next hit on ${who} comes back as HP, up to ${part} of ${sum}. Waits for ${turns}`;
    case "haven":
      return `Heals ${who} for ${part} of ${sum}, every round for ${s.lasts} rounds`;
    case "sacrifice":
      return `Gives a quarter of your HP to ${who}. ${percent(RULES.sacrificeArrives)} of it arrives, with ${part} of ${sum} on top`;
    case "revive":
      return `Brings back ${who} who is down, with ${sum} as HP. ${percent(RULES.reviveLeast)} of their full HP at least, and ${percent(RULES.reviveMost)} at most`;
    case "guard":
      return `Takes the next hit meant for ${who}, and takes ${part} of ${sum} off it. Waits for ${turns}`;
  }
}

/** What an ability does in a fight, in one line. */
export function abilityEffect(a: { type: AbilityKind; attribute: AttributeKey; cost: number; cooldown: number } & Make): string {
  if (a.type === "TRAVEL") return "Travel";
  const attribute = ATTRIBUTES[a.attribute].label;
  if (a.type === "PASSIVE") return `Passive, +${RULES.passiveBonus} ${attribute}`;
  const support = a.type === "SUPPORT" ? readSupport(a) : null;
  const wait = a.extra === "ultimate" ? "once in a fight" : a.cooldown === 0 ? "no cooldown" : `${a.cooldown} turn cooldown`;
  const does = support ? supportEffect(support, attribute, abilityPower(a)) : `${a.damageType ? `${DAMAGE[a.damageType].label}. ` : ""}Hits with ${attribute} + ${abilityPower(a)} power`;
  return `${does}. ${energyCost({ ...a, support })} energy, ${wait}`;
}

/** Several short facts in a row, each closed with one full stop however it came. */
export const sentences = (parts: string[]) => parts.map((p) => p.replace(/\.$/, "")).join(". ");

/** The rest of it, where there is any: the extra, what it is made of, and whether it can be switched off. */
export function abilityNotes(a: { type: AbilityKind } & Make): string[] {
  if (a.type !== "ACTIVE" && a.type !== "SUPPORT") return [];
  const twist = a.type === "SUPPORT" ? readSupport(a)?.twist : null;
  const extra = twist ? TWISTS[twist] : extraOf(a.extra);
  return [extra && `${extra.label}. ${extra.does}`, a.sources?.length && `Made of ${a.sources.join(" and ")}`, a.origin === "gear" && "From gear, so it can be switched off"].filter((x): x is string => Boolean(x));
}
