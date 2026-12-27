import { activeBan } from "../ban-rules";
import { db } from "../db";
import type { Viewer } from "../roles";
import { readLook, readSwitches, topTier } from "./state";

/** What the pages and Skeets' commands show about boosters. Nothing in here changes anything. */

const boosting = () => db.booster.findMany({ where: { boosts: { gt: 0 } }, orderBy: { since: "asc" } });

/** Everybody with perks from a boost of their own, the highest tier first, then whoever has been at it longest. `unlinked` have no forum account connected. */
export async function patrons() {
  const [users, boosters] = await Promise.all([
    db.user.findMany({
      where: { boosterTier: { gt: 0 }, bans: { none: activeBan() } },
      orderBy: [{ boosterTier: "desc" }, { boosterSince: "asc" }],
      select: { id: true, username: true, avatarUrl: true, boosterTier: true, boosterSince: true, boosterEndsAt: true, boosterGift: true, discord: { select: { discordId: true } } },
    }),
    boosting(),
  ]);
  const accounts = new Set(boosters.map((b) => b.discordId));
  const linked = await db.discordLink.findMany({ where: { discordId: { in: [...accounts] } }, select: { discordId: true } });
  // A tier that staff gave is a present to them, so it does not belong on a list of people to thank.
  const list = users.filter((u) => u.boosterGift === 0 || accounts.has(u.discord?.discordId ?? ""));
  return { list: list.map(({ boosterGift, discord, ...u }) => ({ ...u, discordId: discord?.discordId ?? null })), unlinked: accounts.size - linked.length };
}
export type Patron = Awaited<ReturnType<typeof patrons>>["list"][number];

/** One player's own standing: what they have, until when, and what they were paid. */
export async function myBoost(viewer: Pick<Viewer, "id">) {
  const [user, stipends] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { boosterTier: true, boosterSince: true, boosterEndsAt: true, boosterGift: true, boosterGiftUntil: true, boostCoins: true, discord: { select: { discordId: true } } } }),
    db.boosterStipend.findMany({ where: { userId: viewer.id }, orderBy: { period: "desc" }, take: 6, select: { period: true, tier: true, coins: true } }),
  ]);
  const boost = user.discord ? await db.booster.findUnique({ where: { discordId: user.discord.discordId }, select: { boosts: true } }) : null;
  return { tier: user.boosterTier, since: user.boosterSince, endsAt: user.boosterEndsAt, gift: user.boosterGift, giftUntil: user.boosterGiftUntil, coins: user.boostCoins, linked: Boolean(user.discord), boosts: boost?.boosts ?? 0, stipends };
}

/** Everything the Boosters tab of the admin page needs. */
export async function boosterDesk() {
  const [boosters, users, look, switches] = await Promise.all([
    boosting(),
    db.user.findMany({ where: { OR: [{ boosterTier: { gt: 0 } }, { boosterGift: { gt: 0 } }] }, orderBy: { username: "asc" }, select: { id: true, username: true, boosterTier: true, boosterEndsAt: true, boosterGift: true, boosterGiftUntil: true } }),
    readLook(),
    readSwitches(),
  ]);
  const links = await db.discordLink.findMany({ where: { discordId: { in: boosters.map((b) => b.discordId) } }, select: { discordId: true, user: { select: { username: true, boosterTier: true } } } });
  const player = new Map(links.map((l) => [l.discordId, l.user]));
  return {
    // Counted again, so that putting a number right shows at once.
    look: { ...look, loose: look.whole && boosters.length > 0 ? look.total - boosters.reduce((sum, b) => sum + b.boosts, 0) : 0 },
    switches,
    topTier: topTier(switches),
    boosters: boosters.map((b) => ({ id: b.id, name: b.name, since: b.since, boosts: b.boosts, player: player.get(b.discordId) ?? null })),
    gifts: users.filter((u) => u.boosterGift > 0),
    ending: users.filter((u) => u.boosterEndsAt),
  };
}
export type BoosterDesk = Awaited<ReturnType<typeof boosterDesk>>;
