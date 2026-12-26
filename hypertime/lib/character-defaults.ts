import { ATTRIBUTE_KEYS, type StatBlock } from "./attributes";
import { RULES } from "./rules";
import type { CharacterInput } from "./schemas";

/** A blank sheet. Kept out of the form component so server pages can read it too. */
export const EMPTY_CHARACTER: CharacterInput = {
  name: "",
  kind: "CANON",
  alias: "",
  species: "",
  factionId: null,
  backstory: "",
  portraitUrl: null,
  stats: Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, RULES.attributeDefault])) as StatBlock,
  abilities: [],
  cosmetics: [],
};
