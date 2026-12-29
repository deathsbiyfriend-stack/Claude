import { ABILITY_TYPES, type AbilityKind } from "./ability-text";
import { ApiError } from "./api";
import { ATTRIBUTE_KEYS, ATTRIBUTES, pickStats } from "./attributes";
import { lockPlayer } from "./boosters/purse";
import { keysOf, PIECES, type Part } from "./cards/catalog";
import { DEFAULT_POST } from "./cards/post-look";
import { allowance } from "./characters";
import { finishOf, plainFinish } from "./comics/finishes";
import { db, type Tx } from "./db";
import { coinsChanged, getRanks, saveStats } from "./economy";
import { fontOf } from "./fonts";
import { DAMAGE, readResistances } from "./powers";
import { coinsBack, limitSince, whyLess, type Undo } from "./refunds";
import { abilityLimits, calculateTotal, getRank, type Rank } from "./stats";
import type { Prisma } from "../generated/prisma/client";

/** What somebody bought, and giving it back. The page and the refund itself ask `standing` the same question, so they cannot disagree. */

const include = {
  item: { select: { sku: true, type: true, cosmeticType: true, design: true } },
  character: { select: { id: true, name: true, alias: true, approved: true, resistances: true, stats: true, abilities: { select: { type: true } }, immunities: { where: { status: { in: ["ASKED", "GRANTED", "ACTIVE"] } }, take: 1, select: { id: true } }, combatants: { where: { encounter: { status: "ACTIVE" } }, take: 1, select: { id: true } } } },
} satisfies Prisma.PurchaseInclude;
type Row = Prisma.PurchaseGetPayload<{ include: typeof include }>;

type Facts = { now: Date; ranks: Rank[]; held: Map<string, number>; freeSlots: number; lastTurn: Map<string, Date>; written: Set<string>; fullBefore: number };
/** `full` says why it is not everything, when it is not. */
export type Standing = { back: number; boost: number; less: string | null } | { no: string };

/** Everything that decides whether something can go back, asked once for the whole list. */
async function learn(tx: Tx | typeof db, userId: string, rows: Row[], now: Date): Promise<Facts> {
  const open = rows.filter((r) => !r.refundedAt);
  const fighters = [...new Set(open.flatMap((r) => (r.undo && r.characterId ? [r.characterId] : [])))];
  const fonts = open.flatMap((r) => (r.item?.cosmeticType === "FONT" ? [(r.item.design as { font?: string }).font ?? ""] : [])).filter((f) => fontOf(f));
  const [ranks, inventory, allowed, recent, turns, written] = await Promise.all([
    getRanks(tx),
    tx.inventory.findMany({ where: { userId }, select: { itemId: true, quantity: true } }),
    allowance(tx, userId),
    tx.purchase.findMany({ where: { userId, refundedAt: { gt: limitSince(now) }, refund: { gt: 0 } }, select: { cost: true, refund: true } }),
    fighters.length === 0 ? [] : tx.$queryRaw<{ id: string; at: Date }[]>`
      SELECT c."characterId"::text AS id, max(p."createdAt") AS at FROM combatants c JOIN posts p ON p.kind = 'COMBAT' AND p."combatLog"->>'encounterId' = c."encounterId"::text
      WHERE c."characterId" = ANY(${fighters}::uuid[]) GROUP BY 1`,
    Promise.all(fonts.map(async (font) => ((await tx.post.count({ where: { authorId: userId, content: { contains: `[font=${font}]`, mode: "insensitive" } }, take: 1 })) > 0 ? font : null))),
  ]);
  return {
    now,
    ranks,
    held: new Map(inventory.map((i) => [i.itemId, i.quantity])),
    freeSlots: Math.max(0, Math.min(allowed.bought, allowed.slots - allowed.canon)),
    lastTurn: new Map(turns.map((t) => [t.id, t.at])),
    written: new Set(written.filter((f) => f !== null)),
    fullBefore: recent.filter((r) => r.refund === r.cost).length,
  };
}

/** Whether one purchase can go back, and for how much. `rows` is everything they bought, the newest first. */
function standing(p: Row, rows: Row[], f: Facts): Standing {
  const no = stuck(p, rows, f);
  if (no) return { no };
  const font = p.item?.cosmeticType === "FONT" ? (p.item.design as { font?: string }).font : undefined;
  const less = whyLess(p, f.fullBefore, font && f.written.has(font) ? "You have written with it, and those posts keep it, so half comes back." : null, f.now);
  return { ...coinsBack(p, less === null), less };
}

function stuck(p: Row, rows: Row[], f: Facts): string | null {
  if (!p.itemId || !p.item) return "The shop does not have this any more.";
  // Of several health packs, the oldest are used first. What is left belongs to the newest purchases.
  const place = rows.filter((r) => r.itemId === p.itemId && !r.refundedAt && raised(r) === raised(p)).indexOf(p);
  const left = f.held.get(p.itemId) ?? 0;
  switch (p.type) {
    case "COSMETIC":
      return left > 0 && place === 0 ? null : "You do not have this any more.";
    case "CONSUMABLE":
      return place < left ? null : "Already used in a fight.";
    case "OC_TOKEN":
      return place < left ? null : "Already used for a character.";
    case "CANON_SLOT":
      return place < f.freeSlots ? null : "One of your characters is in this slot.";
    case "RANK_UP":
      return raised(p) ? undoing(p, f) : place < left ? null : "Already used for a rank.";
    default:
      return undoing(p, f);
  }
}

/** Ranks used to be sold as a token to keep. Everything since then went straight to a character. */
const raised = (p: Row) => p.type === "RANK_UP" && p.name.startsWith("Raised ");

const calledBy = (c: { name: string; alias: string | null }) => c.alias || c.name;
const same = (a: Record<string, number>, b: Record<string, number>) => ATTRIBUTE_KEYS.every((k) => a[k] === b[k]);

/** Training, ranks and resistances can be undone as long as nothing was built on them. */
function undoing(p: Row, f: Facts): string | null {
  const undo = p.undo as Undo | null;
  if (!undo) return "This is from before refunds, so there is no way to undo it.";
  const c = p.character;
  if (!c?.stats) return "That character is gone.";
  const name = calledBy(c);
  if (!c.approved) return `${name} has to be approved and in play.`;
  if (c.combatants.length > 0) return `${name} is in a fight.`;
  if ((f.lastTurn.get(c.id)?.getTime() ?? 0) > p.createdAt.getTime()) return `${name} has been in a fight with it.`;
  if (undo.kind === "resistance") return readResistances(c.resistances).some((r) => r.type === undo.type && r.from === "shop" && r.tier === "minor") ? null : `${name} does not have this any more.`;
  if (undo.kind === "major") return readResistances(c.resistances)[0]?.tier === "major" ? null : `${name} does not have this any more.`;
  if (!same(pickStats(c.stats), undo.after)) return `${name}’s points have changed since. If you bought something for them after this, return that first.`;
  const room = abilityLimits(getRank(calculateTotal(undo.before), f.ranks).order);
  const over = (Object.keys(ABILITY_TYPES) as AbilityKind[]).find((type) => c.abilities.filter((a) => a.type === type).length > room[type] - (type === "PASSIVE" ? c.immunities.length : 0));
  return over ? `${name} uses an ability that came with this rank. Take one of the ${ABILITY_TYPES[over].plural} off their sheet first.` : null;
}

const everything = (tx: Tx | typeof db, userId: string) => tx.purchase.findMany({ where: { userId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], include });

/** What a purchase did to a character, in a few words. */
function detail(p: Row) {
  const undo = p.undo as Undo | null;
  if (undo?.kind === "resistance") return DAMAGE[undo.type].label.toLowerCase();
  if (undo?.kind !== "stats" || p.type !== "ATTRIBUTE_UP") return null;
  const key = ATTRIBUTE_KEYS.find((k) => undo.after[k] !== undo.before[k]);
  return key ? `+${undo.after[key] - undo.before[key]} ${ATTRIBUTES[key].label.toLowerCase()}` : null;
}

/** What goes when it is returned, said before they press the button. */
function loses(p: Row, ranks: Rank[]) {
  const undo = p.undo as Undo | null;
  const name = p.character ? calledBy(p.character) : "";
  if (undo?.kind === "major") return `Their resistance goes back from major to minor.`;
  if (undo?.kind === "resistance") return `${name} loses this resistance.`;
  if (undo?.kind === "stats") {
    const [was, now] = [getRank(calculateTotal(undo.before), ranks), getRank(calculateTotal(undo.after), ranks)];
    return `${name} loses the points it gave.${was.order < now.order ? ` They go back to ${was.rankName}, without what ${now.rankName} brought.` : ""}`;
  }
  if (p.type === "CANON_SLOT") return "You have room for one canon character fewer.";
  if (p.type !== "COSMETIC") return "One of them leaves your inventory.";
  const kind = p.item?.cosmeticType;
  if (kind === "BANNER" || kind === "SCENE") return "It comes off your profile.";
  if (kind === "FONT") return "You cannot write in it any more. What you already posted in it stays as it is.";
  if (kind === "PHONE") return "Phones that wear it go back to the plain one.";
  if (kind === "COMIC") return "Variant covers that wear it go back to plain foil or the plain hologram.";
  return kind === "CARD" ? "It comes off every card that wears it." : "Your characters take it off.";
}

export type Bought = { id: string; name: string; detail: string | null; cost: number; at: Date; for: { id: string; name: string } | null; returned: { at: Date; coins: number } | null; standing: Standing | null; loses: string };
/** Everything somebody ever bought, the newest first, with what they spent and what came back. */
export async function spending(userId: string): Promise<{ list: Bought[]; spent: number; back: number; fullUsed: number }> {
  const rows = await everything(db, userId);
  const facts = await learn(db, userId, rows, new Date());
  return {
    list: rows.map((p) => ({
      id: p.id, name: p.name, detail: detail(p), cost: p.cost, at: p.createdAt, loses: loses(p, facts.ranks),
      for: p.character && { id: p.character.id, name: calledBy(p.character) },
      returned: p.refundedAt && { at: p.refundedAt, coins: p.refund },
      standing: p.refundedAt ? null : standing(p, rows, facts),
    })),
    spent: rows.reduce((sum, p) => sum + p.cost, 0),
    back: rows.reduce((sum, p) => sum + p.refund, 0),
    fullUsed: facts.fullBefore,
  };
}

/** Puts the free piece back wherever they wore this one: every look of every character, and the box around their posts. */
async function takeOff(tx: Tx, userId: string, part: Part, key: string, characterId?: string) {
  const free = JSON.stringify(keysOf(part)[0]);
  const whose = characterId ? await tx.character.findMany({ where: { id: characterId }, select: { id: true } }) : await tx.character.findMany({ where: { userId }, select: { id: true } });
  const ids = whose.map((c) => c.id);
  await tx.$executeRaw`UPDATE card_looks SET design = jsonb_set(design, ARRAY[${part}::text], ${free}::jsonb), "updatedAt" = now() WHERE "characterId" = ANY(${ids}::uuid[]) AND design->>${part}::text = ${key}`;
  if (part === "texture") await tx.$executeRaw`UPDATE card_looks SET design = jsonb_set(design, '{post,texture}', ${free}::jsonb), "updatedAt" = now() WHERE "characterId" = ANY(${ids}::uuid[]) AND design->'post'->>'texture' = ${key}`;
}

async function putBackFont(tx: Tx, userId: string, key: string) {
  for (const [field, free] of [["font", DEFAULT_POST.font], ["headFont", DEFAULT_POST.headFont]] as const)
    await tx.$executeRaw`UPDATE card_looks SET design = jsonb_set(design, ARRAY['post', ${field}::text], ${JSON.stringify(free)}::jsonb), "updatedAt" = now() WHERE "characterId" IN (SELECT id FROM characters WHERE "userId" = ${userId}::uuid) AND design->'post'->>${field}::text = ${key}`;
}

/** Takes the thing itself back. Whether that is possible was decided in `standing`. */
async function giveUp(tx: Tx, userId: string, p: Row, ranks: Rank[]) {
  const itemId = p.itemId!;
  if (p.type === "COSMETIC") {
    await tx.inventory.deleteMany({ where: { userId, itemId } });
    await tx.characterCosmetic.deleteMany({ where: { itemId, character: { userId } } });
    const design = p.item!.design as { part?: Part; key?: string; font?: string; skin?: string; finish?: string };
    if (p.item!.cosmeticType === "CARD" && design.part && design.key) await takeOff(tx, userId, design.part, design.key);
    if (p.item!.cosmeticType === "FONT" && design.font) await putBackFont(tx, userId, design.font);
    if (p.item!.cosmeticType === "PHONE" && design.skin) await tx.phoneAccount.updateMany({ where: { character: { userId }, skinKey: design.skin }, data: { skinKey: null } });
    const finish = p.item!.cosmeticType === "COMIC" ? finishOf(design.finish) : undefined;
    if (finish) await tx.comicVariant.updateMany({ where: { run: { ownerId: userId }, finish: finish.key }, data: { finish: plainFinish(finish.for) } });
    return;
  }
  const undo = p.undo as Undo | null;
  if (!undo) {
    const { count } = await tx.inventory.updateMany({ where: { userId, itemId, quantity: { gte: 1 } }, data: { quantity: { decrement: 1 } } });
    if (count === 0) throw new ApiError(409, "You do not have this any more.");
    // An OC token that is out with an application comes back to its row, so that one stays.
    if (p.type !== "OC_TOKEN") await tx.inventory.deleteMany({ where: { userId, itemId, quantity: { lte: 0 } } });
    return;
  }
  const character = p.character!;
  if (undo.kind === "stats") {
    await saveStats(tx, character.id, undo.before, ranks);
    // A frame or an aura that came with the rank goes with it.
    const { order } = getRank(calculateTotal(undo.before), ranks);
    for (const piece of PIECES.filter((x) => x.rank !== undefined && x.rank > order)) await takeOff(tx, userId, piece.part, piece.key, character.id);
    return;
  }
  const held = readResistances(character.resistances);
  const after = undo.kind === "major" ? held.map((r, i) => (i === 0 ? { ...r, tier: "minor" as const } : r)) : held.filter((r) => !(r.from === "shop" && r.type === undo.type));
  await tx.character.update({ where: { id: character.id }, data: { resistances: after } });
}

/** Returns one thing. `back` is what they were shown, so nobody gets fewer coins than the button said. */
export async function refund(userId: string, purchaseId: string, back: number) {
  const done = await db.$transaction(async (tx) => {
    // Buying, saving a look, changing a sheet and returning things all wait for each other here.
    await lockPlayer(tx, userId);
    const rows = await everything(tx, userId);
    const p = rows.find((r) => r.id === purchaseId);
    if (!p) throw new ApiError(404, "You did not buy that.");
    if (p.refundedAt) throw new ApiError(409, "You already returned that.");
    const facts = await learn(tx, userId, rows, new Date());
    const now = standing(p, rows, facts);
    if ("no" in now) throw new ApiError(409, `${p.name} cannot go back. ${now.no}`);
    if (now.back !== back) throw new ApiError(409, `${now.less ?? "The amount has changed."} That is ${now.back} coins. Reload the page and look again.`);
    await giveUp(tx, userId, p, facts.ranks);
    await tx.purchase.update({ where: { id: p.id }, data: { refundedAt: facts.now, refund: now.back } });
    await tx.coinTransaction.create({ data: { userId, amount: now.back, reason: `Returned ${p.undo && p.character ? `${p.name} for ${calledBy(p.character)}` : p.name}`, dedupeKey: `refund:${p.id}` } });
    const { coins } = await tx.user.update({ where: { id: userId }, data: { coins: { increment: now.back }, boostCoins: { increment: now.boost } }, select: { coins: true } });
    return { name: p.name, back: now.back, coins };
  });
  coinsChanged(userId);
  return done;
}
