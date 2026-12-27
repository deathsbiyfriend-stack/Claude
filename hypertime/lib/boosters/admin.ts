import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import type { Viewer } from "../roles";
import { wakeSkeets } from "../skeets/handle";
import { tierInfo } from "./perks";
import { settleBoosters } from "./settle";
import { saveSwitches, type Switches } from "./state";

/** What an admin can do about boosters. Everybody it touches is settled at once, not at the next look. */
const day = (at: Date) => at.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

const settled = async () => {
  await settleBoosters();
  wakeSkeets();
};

/** Turns something on or off for everybody at once. */
export async function setSwitches(patch: Partial<Switches>) {
  await saveSwitches(patch);
  await settled();
}

/** Puts right how many boosts somebody has, because Discord does not say. Skeets counts on from there. */
export async function correctBoosts(viewer: Viewer, id: string, boosts: number) {
  const row = await db.booster.findUnique({ where: { id } });
  if (!row || row.boosts === 0) throw new ApiError(404, "They do not boost the server any more.");
  if (row.boosts === boosts) throw new ApiError(409, `${row.name} already counts as ${boosts}.`);
  await db.booster.update({ where: { id }, data: { boosts } });
  const link = await db.discordLink.findUnique({ where: { discordId: row.discordId }, select: { userId: true } });
  await audit(viewer.id, { ...(link ? { targetType: "USER", targetId: link.userId } : { targetType: "BOOSTER", targetId: id }), action: "BOOSTER_ADJUST", comment: `Counted ${boosts} for ${row.name}, not ${row.boosts}.` });
  await settled();
}

/** Lends somebody a tier without a boost, until a day or until it is taken back. It brings everything but the coins. */
export async function setGift(viewer: Viewer, userId: string, tier: number, until: Date | null, reason: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { username: true, boosterGift: true, boosterTier: true } });
  if (!user) throw new ApiError(404, "That player does not exist.");
  if (tier === 0 && user.boosterGift === 0 && user.boosterTier === 0) throw new ApiError(409, `${user.username} has no booster perks to take back.`);
  if (until && until <= new Date()) throw new ApiError(422, "Choose a day that is still to come.", { until: "Choose a day that is still to come." });
  // Taking it back is a gift that runs out this moment. Whatever their own boosts bring stays.
  await db.user.update({ where: { id: userId }, data: tier === 0 ? { boosterGift: Math.max(1, user.boosterGift), boosterGiftUntil: new Date() } : { boosterGift: tier, boosterGiftUntil: until } });
  await audit(viewer.id, { targetType: "USER", targetId: userId, action: "BOOSTER_ADJUST", comment: `${tier === 0 ? "Took the given tier back" : `Gave ${tierInfo(tier).name}${until ? ` until ${day(until)}` : ""}`}. ${reason}`.trim() });
  await settled();
}
