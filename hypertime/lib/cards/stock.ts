import { fontItem, PAID_FONTS } from "../fonts";
import { itemName, STOCKED } from "./catalog";
import type { Prisma } from "../../generated/prisma/client";

/** The decorations as shop items. Trophies are in the table too, so that they can be owned, but never on sale. */
export const CARD_STOCK = STOCKED.map((p) => ({
  sku: p.sku,
  name: itemName(p),
  description: p.about,
  type: "COSMETIC" as const,
  cosmeticType: "CARD" as const,
  cost: p.price ?? 0,
  design: { part: p.part, key: p.key, ...(p.trophy && { trophy: true }) },
  available: !p.trophy,
})) satisfies Prisma.ShopItemCreateManyInput[];

/** The fonts that have a price. */
export const FONT_STOCK = PAID_FONTS.map((f) => ({
  sku: f.sku,
  name: fontItem(f),
  description: f.about,
  type: "COSMETIC" as const,
  cosmeticType: "FONT" as const,
  cost: f.price!,
  design: { font: f.key },
})) satisfies Prisma.ShopItemCreateManyInput[];
