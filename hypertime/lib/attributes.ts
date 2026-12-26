export const ATTRIBUTE_KEYS = ["strength", "speed", "intelligence", "durability", "energy", "combat"] as const;
export type AttributeKey = (typeof ATTRIBUTE_KEYS)[number];
export type StatBlock = Record<AttributeKey, number>;

export type AttributeInfo = {
  key: AttributeKey;
  label: string;
  /** What the number does, in the words the rules page uses. */
  does: string;
  art: string;
  /** Fill colour, taken from the hero panel that stands for this attribute. */
  color: string;
};

/** Each attribute is represented by one panel of the six-hero strip. */
export const ATTRIBUTES: Record<AttributeKey, AttributeInfo> = {
  strength: { key: "strength", label: "Strength", does: "Powers your basic strike.", art: "/art/stat-strength.webp", color: "#1c9be6" },
  speed: { key: "speed", label: "Speed", does: "Decides who acts first, and a lead adds to every hit.", art: "/art/stat-speed.webp", color: "#f0412f" },
  intelligence: { key: "intelligence", label: "Intelligence", does: "Finds openings in a guard, and keeps out telepathy and magic.", art: "/art/stat-intelligence.webp", color: "#9aa3b5" },
  durability: { key: "durability", label: "Durability", does: "Sets your HP, and softens every hit that is not telepathy or magic.", art: "/art/stat-durability.webp", color: "#ee7a1c" },
  energy: { key: "energy", label: "Energy", does: "The pool your abilities spend from.", art: "/art/stat-energy.webp", color: "#1fb25a" },
  combat: { key: "combat", label: "Combat", does: "Used for a strike when it is higher than Strength.", art: "/art/stat-combat.webp", color: "#f4c21b" },
};

export const ATTRIBUTE_LIST = ATTRIBUTE_KEYS.map((key) => ATTRIBUTES[key]);

/** Prisma stores the governing attribute as an upper-case enum. */
export const toAttributeKey = (value: string) => value.toLowerCase() as AttributeKey;

export function pickStats(source: StatBlock): StatBlock {
  return Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, source[k]])) as StatBlock;
}
