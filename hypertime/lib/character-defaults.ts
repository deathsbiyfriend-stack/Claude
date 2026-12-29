import { ATTRIBUTE_KEYS, type StatBlock } from "./attributes";
import { RULES } from "./rules";
import type { CharacterInput } from "./schemas";

/** A sheet being written. Canon or original starts empty, because the player has to choose. */
export type CharacterDraft = Omit<CharacterInput, "kind"> & {
  kind?: CharacterInput["kind"];
  /** Supporting cast, and for staff whether it is for the whole forum. Not part of the sheet itself. */
  npc?: boolean;
  forForum?: boolean | null;
};

/** A blank sheet. Kept out of the form component so server pages can read it too. */
export const EMPTY_CHARACTER: CharacterDraft = {
  name: "",
  alias: "",
  species: "",
  factionIds: [],
  backstory: "",
  portraitUrl: null,
  stats: Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, RULES.attributeDefault])) as StatBlock,
  abilities: [],
  weaknesses: [],
  resistance: null,
  cosmetics: [],
};
