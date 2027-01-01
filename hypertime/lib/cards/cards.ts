import { z } from "zod";
import { toLoadout } from "@/components/cosmetics";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { pickStats } from "../attributes";
import { db, type Tx } from "../db";
import { PERK_ENDED, priceFor, tierInfo, TOP_TIER } from "../boosters/perks";
import { lockPlayer } from "../boosters/purse";
import { readSwitches, topTier } from "../boosters/state";
import { getRanks, onSaleTo } from "../economy";
import { visibleThreads } from "../forum";
import { fontItem } from "../fonts";
import { threadChanged } from "../notify";
import { mayKeep, mayPlay } from "../npcs/filters";
import { immunityLine, powersOf } from "../powers";
import type { Viewer } from "../roles";
import { getRank, type Rank } from "../stats";
import { byPlace } from "../teams";
import { itemName, piecesLent, type Piece } from "./catalog";
import { asLent, designSchema, LIMITS, notYours, readDesign, startingDesign, type Design } from "./design";
import { fontsNotYours } from "./post-look";
import type { CardLookView, CardPicture, CardUse, CardView } from "./view";

/** What the shop sells for a look: pieces for the card, and fonts for the words in a post. */
const LOOK_ITEMS = ["CARD", "FONT"] as const;
/** Every picture a look has on it, on the card and behind the posts. */
const picturesOn = (d: Design) => [d.portrait.picture, d.banner.picture, d.post.picture.picture].filter((p) => p !== null);

const cardInclude = {
  user: { select: { username: true, boosterTier: true } },
  stats: true,
  phone: { select: { handle: true, closedAt: true } },
  // A card has room for the main one.
  memberships: { orderBy: byPlace, take: 1, select: { faction: { select: { name: true, slug: true, color: true } } } },
  cosmetics: { select: { type: true, item: { select: { design: true } } } },
  immunities: { where: { status: "ACTIVE" }, take: 1 },
  looks: { orderBy: { createdAt: "asc" } },
  pictures: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.CharacterInclude;
type Row = Prisma.CharacterGetPayload<{ include: typeof cardInclude }>;

const toPicture = (p: Row["pictures"][number]): CardPicture => ({ id: p.id, src: p.file, width: p.width, height: p.height, alt: p.alt, blur: p.blur, status: p.moderationStatus, comment: p.modComment });
const toLook = (l: Row["looks"][number]): CardLookView => ({ id: l.id, name: l.name, use: l.use as CardUse, design: readDesign(l.design) });

/** The forum's own NPCs can wear everything there is, whoever of the staff dresses them. */
const tierFor = (character: { isSystemNpc: boolean }, player: { boosterTier: number }) => (character.isSystemNpc ? TOP_TIER : player.boosterTier);

function toView(row: Row, ranks: Rank[], look: CardLookView | null): CardView | null {
  if (!row.stats) return null;
  const rank = getRank(row.stats.total, ranks);
  const team = row.memberships[0]?.faction ?? null;
  const { immunity } = powersOf(row);
  const design = asLent(look?.design ?? startingDesign(team?.color), tierFor(row, row.user));
  const used = new Set(picturesOn(design));
  return {
    id: row.id,
    name: row.name,
    alias: row.alias,
    player: row.user.username,
    handle: row.phone && !row.phone.closedAt ? row.phone.handle : null,
    team,
    rank: { name: rank.rankName, order: rank.order },
    total: row.stats.total,
    scale: row.stats.scale,
    stats: pickStats(row.stats),
    immune: immunity ? immunityLine(immunity) : null,
    portraitUrl: row.portraitUrl,
    loadout: toLoadout(row.cosmetics),
    pictures: row.pictures.filter((p) => used.has(p.id) && p.moderationStatus === "APPROVED").map((p) => ({ ...toPicture(p), comment: null })),
    design,
    look: look && { id: look.id, name: look.name },
    // An NPC wears what their player has. The mark of a booster stays with the characters people play.
    booster: row.isNpc ? 0 : row.user.boosterTier,
    cast: row.isSystemNpc ? "forum" : row.isNpc ? "npc" : null,
    nemesis: row.isNemesis,
    record: { wins: row.skirmishWins, losses: row.skirmishLosses },
  };
}

/**
 * The cards of everybody in one thread, by character. In a fight they wear the look made for fights, if there is
 * one. Otherwise it is the look picked for this thread, and failing that the main one.
 */
export async function cardsFor(ids: string[], viewer: Viewer | null, at: { threadId?: string; fighting?: string[] } = {}): Promise<Record<string, CardView>> {
  if (ids.length === 0) return {};
  const [rows, ranks, picked] = await Promise.all([
    db.character.findMany({ where: { id: { in: ids } }, include: cardInclude }),
    getRanks(),
    at.threadId ? db.threadLook.findMany({ where: { threadId: at.threadId, characterId: { in: ids } }, select: { characterId: true, lookId: true } }) : [],
  ]);
  const choice = new Map(picked.map((p) => [p.characterId, p.lookId]));
  const cards: Record<string, CardView> = {};
  for (const row of rows) {
    const fighting = at.fighting?.includes(row.id);
    const chosen = (fighting && row.looks.find((l) => l.use === "FIGHT")) || row.looks.find((l) => l.id === choice.get(row.id)) || row.looks.find((l) => l.use === "MAIN");
    const view = toView(row, ranks, chosen ? toLook(chosen) : null);
    if (view) cards[row.id] = view;
  }
  return cards;
}

/** The looks somebody can switch between in one thread, for each of their characters that has a choice. */
export async function looksFor(ids: string[], threadId: string): Promise<Record<string, { chosen: string; looks: { id: string; name: string }[] }>> {
  if (ids.length === 0) return {};
  const [looks, picked] = await Promise.all([
    db.cardLook.findMany({ where: { characterId: { in: ids } }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, use: true, characterId: true } }),
    db.threadLook.findMany({ where: { threadId, characterId: { in: ids } }, select: { characterId: true, lookId: true } }),
  ]);
  const choices = ids.flatMap((id) => {
    const own = looks.filter((l) => l.characterId === id);
    const main = own.find((l) => l.use === "MAIN");
    return main && own.length > 1 ? [[id, { chosen: picked.find((p) => p.characterId === id)?.lookId ?? main.id, looks: own.map(({ id, name }) => ({ id, name })) }] as const] : [];
  });
  return Object.fromEntries(choices);
}
export type LookChoices = Awaited<ReturnType<typeof looksFor>>;

/** Every look of one character, each as a finished card. The main one first. */
export async function showcase(id: string): Promise<{ use: CardUse; view: CardView }[]> {
  const [row, ranks] = await Promise.all([db.character.findUnique({ where: { id }, include: cardInclude }), getRanks()]);
  if (!row) return [];
  const looks = row.looks.map(toLook).sort((a, b) => Number(b.use === "MAIN") - Number(a.use === "MAIN"));
  return looks.flatMap((look) => toView(row, ranks, look) ? [{ use: look.use, view: toView(row, ranks, look)! }] : []);
}

const mine = { droppedAt: null } satisfies Prisma.CharacterWhereInput;
const notFound = () => new ApiError(404, "That character does not exist.");

/** Everything a player can put on a look: what they own, and what a booster has on loan. */
async function has(tx: Tx | typeof db, viewer: Pick<Viewer, "id">, character: { isSystemNpc: boolean } | null): Promise<ReadonlySet<string>> {
  if (character?.isSystemNpc) return new Set((await tx.shopItem.findMany({ where: { cosmeticType: { in: [...LOOK_ITEMS] } }, select: { sku: true } })).flatMap((i) => i.sku ?? []));
  const [held, user] = await Promise.all([tx.inventory.findMany({ where: { userId: viewer.id, item: { cosmeticType: { in: [...LOOK_ITEMS] } } }, select: { item: { select: { sku: true } } } }), tx.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { boosterTier: true } })]);
  return new Set([...held.map((h) => h.item.sku), ...piecesLent(user.boosterTier).map((p) => p.sku)]);
}

/** The studio for one character: every look, every picture, and what its player owns. */
export async function studio(viewer: Viewer, id: string) {
  const row = await db.character.findFirst({ where: { id, ...mine, ...mayKeep(viewer) }, include: cardInclude });
  const [ranks, stock, held, switches] = await Promise.all([
    getRanks(),
    db.shopItem.findMany({ where: { cosmeticType: { in: [...LOOK_ITEMS] }, ...onSaleTo(viewer) }, select: { id: true, sku: true, cost: true, cosmeticType: true, available: true } }),
    has(db, viewer, row),
    readSwitches(),
  ]);
  const base = row && toView(row, ranks, null);
  if (!row || !base) return null;
  return { view: base, looks: row.looks.map(toLook), pictures: row.pictures.map(toPicture), stock: stock.map(({ cosmeticType, ...s }) => ({ ...s, cost: priceFor({ cost: s.cost, cosmeticType }, viewer.boosterTier) })), owned: [...held], approved: row.approved, tier: viewer.boosterTier, topTier: topTier(switches) };
}
export type StudioData = NonNullable<Awaited<ReturnType<typeof studio>>>;

export const lookSchema = z.object({
  name: z.string().trim().min(1, "Give this look a name.").max(LIMITS.name, `The name can be at most ${LIMITS.name} characters.`),
  use: z.enum(["MAIN", "FIGHT"]).nullable(),
  design: designSchema,
});
type LookInput = z.output<typeof lookSchema>;

const howToGet = (p: Piece) => (p.trophy ? "only staff can give it" : p.rank !== undefined ? "a higher rank brings it" : "it is in the shop");

/** Nobody can wear what they do not have, or put up a picture that is not theirs. */
async function assertAllowed(tx: Tx, viewer: Viewer, row: { id: string; isSystemNpc: boolean; stats: { total: number } | null }, design: Design) {
  const [owned, ranks] = await Promise.all([has(tx, viewer, row), getRanks(tx)]);
  const fonts = fontsNotYours(design.post, owned);
  if (fonts.length > 0) throw new ApiError(403, `You do not have the ${fonts.map(fontItem).join(" or the ")} yet. ${fonts.length > 1 ? "They are" : "It is"} in the shop.`);
  const missing = notYours(design, owned, getRank(row.stats?.total ?? 0, ranks).order);
  const lapsed = missing.filter((p) => p.booster);
  if (lapsed.length > 0) throw new ApiError(403, `${lapsed.map(itemName).join(" and ")}: ${PERK_ENDED}`, Object.fromEntries(lapsed.map((p) => [`design.${p.part}`, PERK_ENDED])));
  if (missing.length > 0) throw new ApiError(403, `You do not have ${missing.map((p) => `the ${itemName(p)} (${howToGet(p)})`).join(" or ")}.`, Object.fromEntries(missing.map((p) => [`design.${p.part}`, "This is not yours yet."])));
  const pictures = [...new Set(picturesOn(design))];
  if (pictures.length > 0 && (await tx.cardPicture.count({ where: { id: { in: pictures }, characterId: row.id, moderationStatus: { not: "DENIED" } } })) !== pictures.length)
    throw new ApiError(422, "One of the pictures on this look is gone, or was turned down. Choose another.", { "design.portrait": "Choose another picture." });
}

/** Saves one look, or makes a new one when there is no id. Everybody sees it at once. */
export async function saveLook(viewer: Viewer, characterId: string, lookId: string | null, input: LookInput): Promise<CardLookView> {
  return db.$transaction(async (tx) => {
    await lockPlayer(tx, viewer.id);
    // One save at a time for each character, so two tabs cannot both make the main look.
    await tx.$queryRaw`SELECT 1 FROM characters WHERE id = ${characterId}::uuid FOR UPDATE`;
    const row = await tx.character.findFirst({ where: { id: characterId, ...mine, ...mayKeep(viewer) }, include: { stats: { select: { total: true } }, looks: true } });
    if (!row) throw notFound();
    const current = lookId ? row.looks.find((l) => l.id === lookId) : null;
    if (lookId && !current) throw new ApiError(404, "That look is gone. Somebody deleted it in another tab.");
    const most = tierInfo(tierFor(row, viewer)).looks;
    if (!current && row.looks.length >= most) throw new ApiError(409, `${row.name} has ${row.looks.length} looks, and you can have ${most} for each character. Delete one first.`);
    if (row.looks.some((l) => l.id !== lookId && l.name.toLowerCase() === input.name.toLowerCase())) throw new ApiError(409, "Another look has that name already.", { name: "Another look has that name already." });
    await assertAllowed(tx, viewer, row, input.design);

    const others = row.looks.filter((l) => l.id !== lookId);
    const main = others.find((l) => l.use === "MAIN");
    const use = input.use === "MAIN" || !main ? "MAIN" : input.use;
    if (current?.use === "MAIN" && input.use !== "MAIN" && others.length > 0) throw new ApiError(409, "One look has to be the main one. Open another look and make that the main one first.");
    if (use) await tx.cardLook.updateMany({ where: { characterId, use, id: { not: lookId ?? undefined } }, data: { use: null } });
    const data = { name: input.name, use, design: input.design };
    return toLook(current ? await tx.cardLook.update({ where: { id: current.id }, data }) : await tx.cardLook.create({ data: { ...data, characterId } }));
  });
}

export async function deleteLook(viewer: Viewer, characterId: string, lookId: string) {
  const look = await db.cardLook.findFirst({ where: { id: lookId, characterId, character: { ...mine, ...mayKeep(viewer) } }, include: { character: { select: { _count: { select: { looks: true } } } } } });
  if (!look) throw new ApiError(404, "That look is already gone.");
  if (look.use === "MAIN" && look.character._count.looks > 1) throw new ApiError(409, "This is the main look. Make another one the main look first.");
  await db.cardLook.delete({ where: { id: look.id } });
}

/** Which look a character wears in one thread. No look means whatever they wear everywhere else. */
export async function wearInThread(viewer: Viewer, threadId: string, characterId: string, lookId: string | null) {
  const [thread, character] = await Promise.all([
    db.thread.findFirst({ where: { AND: [{ id: threadId }, visibleThreads(viewer)] }, select: { id: true } }),
    db.character.findFirst({ where: { id: characterId, ...mine, ...mayPlay(viewer.id) }, select: { id: true, looks: { where: { id: lookId ?? undefined }, select: { id: true, name: true, use: true } } } }),
  ]);
  if (!thread) throw new ApiError(404, "That thread does not exist.");
  if (!character) throw notFound();
  const look = lookId ? character.looks.find((l) => l.id === lookId) : null;
  if (lookId && !look) throw new ApiError(404, "That look is gone.");
  const where = { threadId_characterId: { threadId, characterId } };
  if (!look || look.use === "MAIN") await db.threadLook.deleteMany({ where: { threadId, characterId } });
  else await db.threadLook.upsert({ where, create: { threadId, characterId, lookId: look.id }, update: { lookId: look.id } });
  threadChanged(threadId);
}
