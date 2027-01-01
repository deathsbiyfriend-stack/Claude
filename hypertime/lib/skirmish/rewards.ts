import { db, type Tx } from "../db";
import { award } from "../economy";
import { notify } from "../notify";
import type { SideKey, Skirmish as Battle } from "./engine";
import { SKIRMISH, winPay } from "./rules";
import { endWords } from "./words";

/** What a skirmish leaves behind: coins for whoever won, and the record. */
type Seats = { id: string; seats: { id: string; characterId: string; userId: string; side: SideKey }[] };

/** Everybody this player has beaten for coins within the last week. */
async function beatenLately(tx: Tx, userId: string, except: string) {
  const since = new Date(Date.now() - SKIRMISH.days * 24 * 60 * 60_000);
  const won = await tx.skirmishSeat.findMany({ where: { userId, coins: { gt: 0 }, fightId: { not: except }, fight: { endedAt: { gte: since } } }, select: { side: true, fight: { select: { seats: { select: { userId: true, side: true } } } } } });
  return new Set(won.flatMap((w) => w.fight.seats.filter((s) => s.side !== w.side).map((s) => s.userId)));
}

/**
 * Who is paid, worked out in the moment it ends. Everybody who won gets the same, once, however many they brought. They
 * have to have made a move, to still be in it, and to have beaten somebody they were not paid for within the last week.
 */
export async function payFor(tx: Tx, fight: Seats, b: Battle, winner: SideKey) {
  const fought = fight.seats.filter((s) => b.fighters.some((f) => f.characterId === s.characterId));
  const full = winPay(new Set(fought.map((s) => s.userId)).size, b.s.round);
  const rivals = new Set(fought.filter((s) => s.side !== winner).map((s) => s.userId));
  const seats = new Map<string, number>();
  for (const userId of new Set(fought.filter((s) => s.side === winner).map((s) => s.userId))) {
    const theirs = fought.filter((s) => s.userId === userId && b.fighters.some((f) => f.characterId === s.characterId && f.state !== "OUT" && f.tally.moves > 0));
    if (theirs.length === 0) continue;
    const old = await beatenLately(tx, userId, fight.id);
    if ([...rivals].some((id) => !old.has(id))) seats.set(theirs[0].id, full);
  }
  return { seats, most: Math.max(0, ...seats.values()) };
}

/** Pays, keeps the record and tells everybody, once. It can be run again at any time, and nothing is given twice. */
export async function settle(fightId: string, by?: string) {
  const fight = await db.skirmish.findUnique({ where: { id: fightId }, include: { seats: { include: { character: { select: { name: true, alias: true } } } }, encounter: { select: { threadId: true } } } });
  if (!fight?.outcome || fight.settledAt) return;
  const { outcome } = fight;
  const names = { A: fight.nameA, B: fight.nameB };
  const fought = fight.startedAt && outcome !== "CANCELLED" ? fight.seats.filter((s) => s.status === "IN" || s.status === "OUT") : [];
  const words = endWords(outcome, fight.how, names);
  for (const s of fought) if (s.coins > 0) await award(s.userId, s.coins, `Skirmish won: ${names.A} vs ${names.B}`, `SKIRMISH_WIN:${fightId}:${s.userId}`);

  // Somebody who gave up has no part in the win, and the loss is still theirs.
  const won = outcome === "A" || outcome === "B" ? fought.filter((s) => s.side === outcome && s.status === "IN") : [];
  const lost = outcome === "A" || outcome === "B" ? fought.filter((s) => s.side !== outcome) : [];
  const first = await db.$transaction(async (tx) => {
    const { count } = await tx.skirmish.updateMany({ where: { id: fightId, settledAt: null }, data: { settledAt: new Date() } });
    if (count === 0) return false;
    const ids = (list: typeof fought, key: "characterId" | "userId") => ({ id: { in: [...new Set(list.map((s) => s[key]))] } });
    await tx.character.updateMany({ where: ids(won, "characterId"), data: { skirmishWins: { increment: 1 } } });
    await tx.character.updateMany({ where: ids(lost, "characterId"), data: { skirmishLosses: { increment: 1 } } });
    await tx.user.updateMany({ where: ids(won, "userId"), data: { skirmishWins: { increment: 1 } } });
    await tx.user.updateMany({ where: ids(lost, "userId"), data: { skirmishLosses: { increment: 1 } } });
    return true;
  });
  if (!first) return;
  for (const userId of new Set(fought.map((s) => s.userId))) {
    const coins = fought.find((s) => s.userId === userId && s.coins > 0)?.coins ?? 0;
    if (userId === by && coins === 0) continue;
    await notify(userId, { type: "COMBAT", title: words.title, body: `${words.line}${coins > 0 ? ` That is ${coins} coins for you.` : ""}`, href: `/threads/${fight.encounter.threadId}#fight` });
  }
}
