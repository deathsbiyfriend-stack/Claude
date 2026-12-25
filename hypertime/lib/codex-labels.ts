import type { CodexCategory } from "../generated/prisma/enums";

export const CODEX_CATEGORIES: { value: CodexCategory; one: string; many: string }[] = [
  { value: "CHARACTER", one: "Character", many: "Characters" },
  { value: "TEAM", one: "Team", many: "Teams" },
  { value: "LOCATION", one: "Place", many: "Places" },
  { value: "CONCEPT", one: "Concept", many: "Concepts" },
];
export const categoryLabel = (value: CodexCategory) => CODEX_CATEGORIES.find((c) => c.value === value)!.one;
