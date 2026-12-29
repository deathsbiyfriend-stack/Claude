import type { Prisma } from "../../generated/prisma/client";

/** What a foil or hologram cover is printed on. Plain silver and the rainbow are free, and the shop has the others. */
type Entry = { name: string; about: string; for: "FOIL" | "HOLO"; price?: number };
const LIST = {
  silver: { name: "Silver foil", about: "The one everybody remembers.", for: "FOIL" },
  gold: { name: "Gold foil", about: "For the issue you want people to keep.", for: "FOIL", price: 200 },
  crimson: { name: "Crimson foil", about: "Red metal. It looks wet when it turns.", for: "FOIL", price: 200 },
  prism: { name: "Rainbow hologram", about: "Every colour, one after another.", for: "HOLO" },
  ice: { name: "Cracked ice", about: "Shards that light up one at a time.", for: "HOLO", price: 300 },
  galaxy: { name: "Galaxy hologram", about: "Stars that were not there a second ago.", for: "HOLO", price: 350 },
} as const satisfies Record<string, Entry>;
export type FinishKey = keyof typeof LIST;
export type Finish = Entry & { key: FinishKey; sku: string };
export const finishSku = (key: string) => `comic-finish-${key}`;
export const FINISHES: Finish[] = (Object.keys(LIST) as FinishKey[]).map((key) => ({ ...LIST[key], key, sku: finishSku(key) }));
export const FINISH_KEYS = Object.keys(LIST) as [FinishKey, ...FinishKey[]];
export const finishOf = (key: string | null | undefined) => FINISHES.find((f) => f.key === key);
export const mayPrint = (f: Finish, owned: ReadonlySet<string>) => f.price === undefined || owned.has(f.sku);
/** The free one, for a cover whose finish was given back or was never chosen. */
export const plainFinish = (type: "FOIL" | "HOLO"): FinishKey => (type === "FOIL" ? "silver" : "prism");

export const COMIC_STOCK = FINISHES.filter((f) => f.price !== undefined).map((f) => ({
  sku: f.sku,
  name: f.name,
  description: `${f.about} For the ${f.for === "FOIL" ? "foil" : "hologram"} covers of your comics.`,
  type: "COSMETIC" as const,
  cosmeticType: "COMIC" as const,
  cost: f.price!,
  design: { finish: f.key },
})) satisfies Prisma.ShopItemCreateManyInput[];
