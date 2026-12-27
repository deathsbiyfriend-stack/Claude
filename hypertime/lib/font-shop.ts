import { ApiError } from "./api";
import { db } from "./db";
import { FONTS, fontsIn, mayUse, type FontKey } from "./fonts";

/** The fonts somebody has bought, as shop codes. */
export const ownedFonts = async (userId: string) => new Set((await db.inventory.findMany({ where: { userId, item: { cosmeticType: "FONT" } }, select: { item: { select: { sku: true } } } })).map((h) => h.item.sku));

/** Nobody can post in a font they have not bought. `before` is what the text was: anything already in there stays. */
export async function assertFonts(userId: string, text: string, before = "") {
  const had = new Set(fontsIn(before).map((f) => f.key));
  const asked = fontsIn(text).filter((f) => f.price !== undefined && !had.has(f.key));
  if (asked.length === 0) return;
  const owned = await ownedFonts(userId);
  const missing = asked.filter((f) => !mayUse(f, owned)).map((f) => f.name);
  if (missing.length > 0) throw new ApiError(403, `${missing.join(" and ")} ${missing.length > 1 ? "are fonts" : "is a font"} you do not have yet. Get ${missing.length > 1 ? "them" : "it"} from the font button or the shop, or take ${missing.length > 1 ? "them" : "it"} out of your writing.`);
}

/** What the font button in a writing box offers: everything free or bought, and what the rest cost. */
export async function fontShelf(userId: string) {
  const [owned, stock] = await Promise.all([ownedFonts(userId), db.shopItem.findMany({ where: { cosmeticType: "FONT", available: true }, orderBy: [{ cost: "asc" }, { name: "asc" }], select: { id: true, sku: true, cost: true } })]);
  return {
    mine: FONTS.filter((f) => mayUse(f, owned)).map((f) => f.key),
    sale: stock.flatMap((s): { key: FontKey; id: string; cost: number }[] => {
      const font = FONTS.find((f) => f.sku === s.sku);
      return font && !mayUse(font, owned) ? [{ key: font.key, id: s.id, cost: s.cost }] : [];
    }),
  };
}
export type FontShelf = Awaited<ReturnType<typeof fontShelf>>;
