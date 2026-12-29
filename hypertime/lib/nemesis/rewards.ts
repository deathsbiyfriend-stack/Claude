import { db } from "../db";
import { award, getRanks } from "../economy";
import { notify } from "../notify";
import { bossOver } from "../phone/newsroom";
import { computeSortOrder } from "../timeline/placement";
import { assemble, readArena } from "./fights";
import { scoreOf } from "./engine";
import type { TierKey } from "./file";
import { heroPay, nemesisPay, PAY } from "./pay";
import { endWords, eventWords } from "./words";
import type { NemesisTrophyKind } from "../../generated/prisma/enums";

/**
 * What a boss fight leaves behind once it is over: coins, trophies, the record, a place in the Time Stream, and a
 * headline. It can be run again at any time, and nothing is given twice.
 */
const FRAME: Record<NemesisTrophyKind, string> = { SLAYER: "card-frame-slayer", CHAMPION: "card-frame-champion", LORD: "card-frame-lord" };
const TROPHY: Record<NemesisTrophyKind, string> = { SLAYER: "Slayer", CHAMPION: "Champion", LORD: "Lord" };

async function giveNemesisTrophy(userId: string, kind: NemesisTrophyKind, of: { nemesisId: string; nemesisName: string; portraitUrl: string | null; threadId: string }) {
  const { count } = await db.nemesisTrophy.createMany({ data: [{ userId, kind, ...of }], skipDuplicates: true });
  const frame = await db.shopItem.findUnique({ where: { sku: FRAME[kind] }, select: { id: true } });
  if (frame) await db.inventory.createMany({ data: [{ userId, itemId: frame.id }], skipDuplicates: true });
  return count > 0;
}

/** Whoever these two players were already paid for a match-up within the last two weeks. */
async function paidLately(fightId: string, ownerId: string, users: string[], side: "heroes" | "nemesis") {
  const since = new Date(Date.now() - PAY.days * 24 * 60 * 60_000);
  const seats = await db.bossSeat.findMany({ where: { userId: { in: users }, fightId: { not: fightId }, ...(side === "heroes" && { coins: { gt: 0 } }), fight: { ownerId, endedAt: { gte: since }, ...(side === "nemesis" && { coins: { gt: 0 } }) } }, select: { userId: true } });
  return new Set(seats.map((s) => s.userId));
}

export async function settle(fightId: string, by?: string) {
  const fight = await db.bossFight.findUnique({
    where: { id: fightId },
    include: {
      nemesis: { select: { portraitUrl: true } },
      roster: { include: { character: { select: { name: true, alias: true } } } },
      watchers: { select: { userId: true } },
      encounter: { select: { threadId: true, thread: { select: { title: true, posts: { where: { isOpening: true, moderationStatus: "APPROVED" }, select: { id: true } } } }, combatants: { include: { character: { include: { stats: true, abilities: true, immunities: { where: { status: "ACTIVE" } }, user: { select: { id: true, username: true } } } } } } } },
    },
  });
  if (!fight?.outcome || fight.settledAt) return;
  const { outcome, ownerId, nemesisName, encounter } = fight;
  const tier = fight.tier as TierKey;
  const done = () => db.bossFight.updateMany({ where: { id: fightId, settledAt: null }, data: { settledAt: new Date() } });
  // Called off, or its Nemesis has been erased in the meantime: there is nothing to give.
  if (outcome === "CANCELLED" || !fight.state || !fight.nemesisId) return void (await done());

  const b = assemble(fight, encounter.combatants, await getRanks());
  const there = fight.roster.filter((r) => b.heroes.some((h) => h.characterId === r.characterId && h.state !== "OUT"));
  const tally = new Map(b.heroes.map((h) => [h.characterId, h.tally]));
  const payees = there.map((r) => ({ id: r.characterId, moves: tally.get(r.characterId)!.moves, score: scoreOf(b, tally.get(r.characterId)!) }));
  const fled = (outcome === "RETREAT" || outcome === "DRAW") && b.boss.hp < b.boss.maxHp / 2;
  const shares = outcome === "HEROES" ? heroPay(tier, fight.rounds, payees) : fled ? heroPay(tier, fight.rounds, payees, PAY.fled) : [];
  const again = await paidLately(fightId, ownerId, there.map((r) => r.userId), "heroes");
  const pay = new Map<string, number>();
  for (const s of shares) {
    const seat = there.find((r) => r.characterId === s.id)!;
    const coins = again.has(seat.userId) ? 0 : s.coins;
    pay.set(s.id, coins);
    if (coins > 0) await award(seat.userId, coins, `Boss fight: ${nemesisName}`, `NEMESIS_FIGHT:${fightId}:${s.id}`);
  }
  // A Nemesis is paid for each new face among those they beat.
  const old = outcome === "NEMESIS" ? await paidLately(fightId, ownerId, fight.roster.filter((r) => tally.has(r.characterId)).map((r) => r.userId), "nemesis") : null;
  const faced = fight.roster.filter((r) => tally.has(r.characterId));
  const ownerCoins = old && faced.length > 0 ? Math.round((nemesisPay(tier, fight.rounds) * faced.filter((r) => !old.has(r.userId)).length) / faced.length) : 0;
  if (ownerCoins > 0) await award(ownerId, ownerCoins, `Boss fight as ${nemesisName}`, `NEMESIS_VICTORY:${fightId}:${fight.nemesisId}`);

  const best = outcome === "HEROES" ? (shares.find((s) => s.best)?.id ?? null) : null;
  const of = { nemesisId: fight.nemesisId, nemesisName, portraitUrl: fight.nemesis?.portraitUrl ?? null, threadId: encounter.threadId };
  const won = new Map<string, NemesisTrophyKind[]>();
  const give = async (userId: string, kind: NemesisTrophyKind) => {
    if (await giveNemesisTrophy(userId, kind, of)) won.set(userId, [...(won.get(userId) ?? []), kind]);
  };
  if (outcome === "HEROES") for (const r of there) await give(r.userId, "SLAYER");
  const champion = there.find((r) => r.characterId === best);
  if (champion) await give(champion.userId, "CHAMPION");
  if (outcome === "NEMESIS") await give(ownerId, "LORD");

  const called = (r: { character: { name: string; alias: string | null } }) => r.character.alias || r.character.name;
  const first = await db.$transaction(async (tx) => {
    const { count } = await tx.bossFight.updateMany({ where: { id: fightId, settledAt: null }, data: { settledAt: new Date(), coins: ownerCoins } });
    if (count === 0) return false;
    for (const r of fight.roster) {
      const t = tally.get(r.characterId);
      if (t) await tx.bossSeat.update({ where: { id: r.id }, data: { score: scoreOf(b, t), coins: pay.get(r.characterId) ?? 0, mvp: r.characterId === best } });
    }
    if (outcome === "HEROES" || outcome === "NEMESIS") await tx.character.update({ where: { id: fight.nemesisId! }, data: outcome === "HEROES" ? { nemesisLosses: { increment: 1 } } : { nemesisWins: { increment: 1 } } });
    // It happened, so it goes at the end of the present. Only in a thread that everybody can read.
    const era = encounter.thread.posts.length > 0 && faced.length > 0 ? await tx.timelineEra.findFirst({ where: { protected: true }, select: { id: true } }) : null;
    if (era) {
      const words = eventWords({ outcome, how: fight.how, name: nemesisName, tier, heroes: faced.map(called), best: champion ? called(champion) : null, rounds: fight.rounds, arena: readArena(fight.arena)?.name ?? null });
      const sortOrder = await computeSortOrder(era.id, null, "end", "after", tx);
      const event = await tx.timelineEvent.create({ data: { ...words, eraId: era.id, sortOrder, authorId: ownerId, threadId: encounter.threadId, characterIds: [fight.nemesisId!, ...faced.map((r) => r.characterId)], type: "EVENT", moderationStatus: "APPROVED" }, select: { id: true } });
      await tx.bossFight.update({ where: { id: fightId }, data: { eventId: event.id } });
    }
    return true;
  });
  if (!first) return;

  const words = endWords(outcome, fight.how, nemesisName);
  const href = `/threads/${encounter.threadId}#fight`;
  const got = (userId: string, coins: number) => [coins > 0 && `${coins} coins`, ...(won.get(userId) ?? []).map((k) => `the ${TROPHY[k]} trophy, with a card frame`)].filter(Boolean).join(" and ");
  for (const r of faced) {
    const gain = got(r.userId, pay.get(r.characterId) ?? 0);
    if (r.userId !== by || gain) await notify(r.userId, { type: "COMBAT", title: words.title, body: `${words.line}${gain ? ` ${called(r)} earned you ${gain}.` : ""}`, href });
  }
  const gain = got(ownerId, ownerCoins);
  if (ownerId !== by || gain) await notify(ownerId, { type: "COMBAT", title: words.title, body: `${words.line}${gain ? ` That is ${gain} for you.` : ""}`, href });
  const known = new Set([ownerId, ...faced.map((r) => r.userId)]);
  for (const w of fight.watchers) if (!known.has(w.userId)) await notify(w.userId, { type: "COMBAT", title: words.title, body: `${words.line} "${encounter.thread.title}" is worth reading to the end.`, href });
  await bossOver(fightId);
}

/** The trophies on somebody's wall, newest first. Whoever did the most helped as well, and one picture says both. */
export async function trophyWall(userId: string) {
  const all = await db.nemesisTrophy.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, kind: true, nemesisId: true, nemesisName: true, portraitUrl: true, threadId: true, createdAt: true } });
  const champion = new Set(all.filter((t) => t.kind === "CHAMPION").map((t) => t.nemesisId));
  return all.filter((t) => t.kind !== "SLAYER" || !champion.has(t.nemesisId));
}
export type Trophy = Awaited<ReturnType<typeof trophyWall>>[number];
