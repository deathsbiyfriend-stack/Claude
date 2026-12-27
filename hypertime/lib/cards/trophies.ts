import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import { notify } from "../notify";
import type { Viewer } from "../roles";
import { PIECES, itemName } from "./catalog";

/** Staff give these out for events, art, long service, or anything else worth marking. They are never for sale. */
export async function giveTrophy(viewer: Viewer, userId: string, sku: string) {
  const piece = PIECES.find((p) => p.sku === sku && p.trophy);
  const [item, user] = await Promise.all([db.shopItem.findUnique({ where: { sku } }), db.user.findUnique({ where: { id: userId }, select: { username: true } })]);
  if (!piece || !item) throw new ApiError(404, "There is no such trophy.");
  if (!user) throw new ApiError(404, "That player does not exist.");
  const { count } = await db.inventory.createMany({ data: [{ userId, itemId: item.id }], skipDuplicates: true });
  if (count === 0) throw new ApiError(409, `${user.username} already has the ${itemName(piece)}.`);
  await audit(viewer.id, { targetType: "USER", targetId: userId, action: "GIVE_TROPHY", comment: itemName(piece) });
  await notify(userId, { type: "COINS", title: `You were given a trophy: ${itemName(piece)}`, body: `${piece.about} Any of your characters can wear it on their card.`, href: "/roster" });
}

export async function takeTrophy(viewer: Viewer, userId: string, sku: string) {
  const piece = PIECES.find((p) => p.sku === sku && p.trophy);
  const { count } = piece ? await db.inventory.deleteMany({ where: { userId, item: { sku } } }) : { count: 0 };
  if (!piece || count === 0) throw new ApiError(404, "They do not have that trophy.");
  await audit(viewer.id, { targetType: "USER", targetId: userId, action: "TAKE_TROPHY", comment: itemName(piece) });
}
