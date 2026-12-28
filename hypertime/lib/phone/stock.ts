import type { Prisma } from "../../generated/prisma/client";
import { PAID_SKINS, skinItem } from "./skins";

/** The phones that have a price. The upgrade that brought the phone put the same rows into the shop. */
export const PHONE_STOCK = PAID_SKINS.map((s) => ({
  sku: s.sku,
  name: skinItem(s),
  description: s.about,
  type: "COSMETIC" as const,
  cosmeticType: "PHONE" as const,
  cost: s.price!,
  design: { skin: s.key },
})) satisfies Prisma.ShopItemCreateManyInput[];
