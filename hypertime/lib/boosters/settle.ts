import type { Prisma } from "../../generated/prisma/client";
import { activeBan } from "../ban-rules";
import { itemName, PIECES } from "../cards/catalog";
import { db, type Tx } from "../db";
import { notify } from "../notify";
import { getIO, rooms } from "../realtime";
import { asTier, MILESTONES, periodOf, tierName, WELCOME_COINS } from "./perks";
import { giftOf, monthsOf, nextStanding, stipendDue, type Change, type Standing } from "./standing";
import { readLook, readSwitches, topTier, type Switches } from "./state";

/**
 * Brings every player in step with what is known about their boosts: the tier, the week of grace, the monthly coins
 * and the trophies. Nothing here talks to Discord. It can run as often as anybody likes, because it only ever does
 * what is still missing.
 *
 * server.ts loads this before Next has started, so nothing here may import from next/*, or anything that does.
 */
const SKUS = MILESTONES.map((m) => m.sku as string);
const day = (at: Date) => at.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const month = (at: Date) => at.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
const number = (n: number) => n.toLocaleString("en-US");

const select = {
  id: true, boosterTier: true, boosterSince: true, boosterEndsAt: true, boosterReminded: true, boosterGift: true, boosterGiftUntil: true,
  discord: { select: { discordId: true } },
  bans: { where: activeBan(), take: 1, select: { id: true } },
  inventory: { where: { item: { sku: { in: SKUS } } }, select: { item: { select: { sku: true } } } },
} satisfies Prisma.UserSelect;
type Row = Prisma.UserGetPayload<{ select: typeof select }>;
type Boost = { id: string; discordId: string; since: Date | null; boosts: number; welcomed: boolean };
type World = { now: Date; switches: Switches; lookedAt: Date | null };

const standingOf = (u: Row): Standing => ({ tier: u.boosterTier, since: u.boosterSince, endsAt: u.boosterEndsAt, reminded: u.boosterReminded, gift: u.boosterGift, giftUntil: u.boosterGiftUntil });
const columns = (s: Standing) => ({ boosterTier: s.tier, boosterSince: s.since, boosterEndsAt: s.endsAt, boosterReminded: s.reminded, boosterGift: s.gift, boosterGiftUntil: s.giftUntil });

/** Everything that should be different for one player. Coins and trophies are only for a boost, never for a gift. */
function plan(u: Row, boost: Boost | null, paid: { mine: number; elsewhere: boolean }, { now, switches, lookedAt }: World) {
  const was = standingOf(u);
  const real = boost && boost.boosts > 0 && boost.since ? { boosts: boost.boosts, since: boost.since } : null;
  const top = topTier(switches);
  const { next, change } = nextStanding(was, { now, top, boost: real, lookedAt });
  const boosting = real && u.bans.length === 0 ? Math.min(asTier(real.boosts), top) : 0;
  const has = new Set(u.inventory.map((i) => i.item.sku));
  return {
    next,
    change,
    moved: JSON.stringify(next) !== JSON.stringify(was),
    stipend: boosting && !paid.elsewhere ? stipendDue(boosting, paid.mine) : 0,
    boosting,
    welcome: boosting > 0 && !boost!.welcomed,
    trophies: boosting > 0 ? MILESTONES.filter((m) => monthsOf(next, now) >= m.months && !has.has(m.sku)) : [],
  };
}
type Plan = ReturnType<typeof plan>;
const idle = (p: Plan) => !p.moved && !p.stipend && !p.welcome && p.trophies.length === 0;

/** Looks at everybody it could matter to, and settles those who are out of step. */
export async function settleBoosters(now = new Date()) {
  const period = periodOf(now);
  const [boosts, switches, look, stipends] = await Promise.all([db.booster.findMany({ where: { boosts: { gt: 0 } } }), readSwitches(), readLook(), db.boosterStipend.findMany({ where: { period } })]);
  const byAccount = new Map(boosts.map((b) => [b.discordId, b]));
  const world: World = { now, switches, lookedAt: look.at ? new Date(look.at) : null };
  const players = await db.user.findMany({ where: { OR: [{ boosterTier: { gt: 0 } }, { boosterGift: { gt: 0 } }, { discord: { discordId: { in: [...byAccount.keys()] } } }] }, select });
  for (const u of players) {
    const account = u.discord?.discordId ?? "";
    const paid = { mine: stipends.find((s) => s.userId === u.id)?.coins ?? 0, elsewhere: stipends.some((s) => s.discordId === account && s.userId !== u.id) };
    if (!idle(plan(u, byAccount.get(account) ?? null, paid, world))) await settleOne(u.id, world);
  }
}

async function settleOne(userId: string, world: World) {
  const { now } = world;
  const period = periodOf(now);
  const done = await db.$transaction(async (tx) => {
    // Read again behind a lock, so that two of these at the same moment cannot both pay.
    await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
    const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select });
    const account = u.discord?.discordId ?? null;
    const boost = account ? await tx.booster.findUnique({ where: { discordId: account } }) : null;
    const mine = await tx.boosterStipend.findUnique({ where: { userId_period: { userId, period } } });
    const theirs = account ? await tx.boosterStipend.findUnique({ where: { discordId_period: { discordId: account, period } } }) : null;
    const p = plan(u, boost, { mine: mine?.coins ?? 0, elsewhere: Boolean(theirs && theirs.userId !== userId) }, world);
    if (idle(p)) return null;

    if (p.moved) await tx.user.update({ where: { id: userId }, data: columns(p.next) });
    let welcome = 0;
    if (p.welcome) {
      // Once for each player and once for each Discord account, whichever of them somebody changes.
      await tx.booster.update({ where: { id: boost!.id }, data: { welcomed: true } });
      welcome = await pay(tx, userId, WELCOME_COINS, "Thank you for your first boost", `booster:welcome:${userId}`);
    }
    let stipend = 0;
    if (p.stipend > 0) {
      const coins = (mine?.coins ?? 0) + p.stipend;
      const row = { discordId: account!, tier: p.boosting, coins };
      await tx.boosterStipend.upsert({ where: { userId_period: { userId, period } }, create: { userId, period, ...row }, update: { ...row, paidAt: now } });
      stipend = await pay(tx, userId, p.stipend, `Boosting in ${month(now)}, ${tierName(p.boosting)}`, `booster:stipend:${userId}:${period}:${coins}`);
    }
    const items = p.trophies.length ? await tx.shopItem.findMany({ where: { sku: { in: p.trophies.map((t) => t.sku) } }, select: { id: true } }) : [];
    if (items.length) await tx.inventory.createMany({ data: items.map((i) => ({ userId, itemId: i.id })), skipDuplicates: true });
    return { ...p, welcome, stipend, trophies: items.length ? p.trophies : [], topUp: Boolean(mine), linked: Boolean(account), gift: giftOf(p.next, now) >= p.next.tier && !p.boosting };
  });
  if (!done) return;
  if (done.welcome + done.stipend > 0) getIO()?.to(rooms.user(userId)).emit("coins:changed");
  for (const n of words(done, world)) await notify(userId, { type: "BOOSTER", href: "/boost", ...n });
}

async function pay(tx: Tx, userId: string, amount: number, reason: string, dedupeKey: string) {
  const { count } = await tx.coinTransaction.createMany({ data: [{ userId, amount, reason, dedupeKey }], skipDuplicates: true });
  if (count === 0) return 0;
  await tx.user.update({ where: { id: userId }, data: { coins: { increment: amount }, boostCoins: { increment: amount } } });
  return amount;
}

type Done = Omit<Plan, "welcome" | "stipend"> & { welcome: number; stipend: number; topUp: boolean; linked: boolean; gift: boolean };
/** What to tell them: one message about their perks with the coins in it, or one about the coins alone. */
function words(d: Done, { now, switches }: World): { title: string; body: string }[] {
  const { next } = d;
  const called = `Booster ${tierName(next.tier)}`;
  const buys = switches.anyCoins ? "" : " They buy anything that does not make a character stronger.";
  const got = [d.welcome > 0 && `${number(d.welcome)} coins to say thank you`, d.stipend > 0 && `${number(d.stipend)} ${d.topUp ? "more " : ""}coins for ${month(now)}`].filter(Boolean).join(", and ");
  const money = got ? ` You also get ${got}.${buys}` : "";
  const until = next.endsAt ? day(next.endsAt) : next.giftUntil ? day(next.giftUntil) : "";
  const about: Partial<Record<Change, { title: string; body: string }>> = {
    started: d.gift
      ? { title: `You were given the ${called} perks`, body: `Gold pieces for your cards, room for more characters, half price on card pieces and more${until ? `, until ${until}` : ""}. Press this to see everything.` }
      : { title: `Thank you for boosting! You are a ${called} now`, body: `Your perks are on: gold pieces for your cards, room for more characters, half price on card pieces and more.${money}` },
    back: { title: "Welcome back! Your booster perks are staying", body: `You boosted again in time, so nothing changes.${money}` },
    up: { title: `You are a ${called} now`, body: `Thank you! There are new pieces for your cards, room for more characters and more coins every month.${money}` },
    down: { title: `You are a ${called} now`, body: "There are fewer boosts from you than before, so your perks follow. Everything in this tier is still yours." },
    ending: { title: d.linked ? "Your boost has ended" : "Your Discord account is not connected any more", body: `Your booster perks stay until ${until}. ${d.linked ? "Boost" : "Connect it"} again before then and nothing changes.` },
    reminder: { title: `Your booster perks end on ${until}`, body: `${d.linked ? "Boost our Discord server" : "Connect your Discord account"} again before then and nothing changes. If not, thank you for everything so far.` },
    ended: { title: "Your booster perks have ended", body: "Your cards are back to pieces of your own. Your coins, everything you bought and every character you made stay yours. Thank you for the support." },
  };
  const told = d.change && about[d.change] ? [about[d.change]!] : got ? [{ title: `You got ${got}`, body: `Thank you for boosting.${buys}` }] : [];
  return [
    ...told,
    ...d.trophies.map((t) => ({ title: `You have boosted for ${t.words}!`, body: `The ${itemName(PIECES.find((p) => p.sku === t.sku)!)} is yours to keep. Any of your characters can wear it on their card.` })),
  ];
}
