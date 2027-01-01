import { activeBan } from "./ban-rules";
import { placeOf, rosterSelect } from "./characters";
import { db } from "./db";
import { ON_SHOW } from "./npcs/filters";
import { readStyle } from "./profile-style";
import { spending } from "./purchases";
import { isMod, type Viewer } from "./roles";

/** The banner and the scene this player has up, if any. */
export async function profileCosmetics(userId: string) {
  const worn = await db.inventory.findMany({ where: { userId, equipped: true, item: { cosmeticType: { in: ["BANNER", "SCENE"] } } }, select: { itemId: true, art: true, item: { select: { cosmeticType: true, design: true } } } });
  const banner = worn.find((w) => w.item.cosmeticType === "BANNER");
  const scene = worn.find((w) => w.item.cosmeticType === "SCENE");
  const design = banner?.item.design as { art?: string; position?: string } | undefined;
  const art = banner?.art ?? design?.art;
  return {
    banner: art ? { art, position: design?.position, custom: Boolean(banner?.art) } : null,
    scene: scene ? { itemId: scene.itemId, scene: (scene.item.design as { scene: string }).scene } : null,
  };
}

export async function getProfile(username: string, viewer: Viewer | null) {
  const user = await db.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" } },
    select: { id: true, username: true, role: true, coins: true, avatarUrl: true, bio: true, themeSongUrl: true, style: true, boosterTier: true, boosterSince: true, createdAt: true, skirmishWins: true, skirmishLosses: true, _count: { select: { posts: { where: { moderationStatus: "APPROVED" } }, threads: true } } },
  });
  if (!user) return null;
  const mine = viewer?.id === user.id;
  const insider = mine || isMod(viewer);

  const [characters, posts, worn, inventory, ledger, bought, ban, bans] = await Promise.all([
    db.character.findMany({
      // The forum's own NPCs are nobody's, whoever made them.
      where: { userId: user.id, droppedAt: null, isSystemNpc: false, ...(!insider && ON_SHOW) },
      orderBy: [{ isNpc: "asc" }, { approved: "desc" }, { stats: { total: "desc" } }],
      select: { ...rosterSelect, moderationStatus: true, approved: true, modComment: true },
    }),
    db.post.findMany({
      where: { authorId: user.id, moderationStatus: "APPROVED", thread: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, kind: true, isOpening: true, createdAt: true, character: { select: { name: true, alias: true } }, characterGone: true, thread: { select: { id: true, title: true } } },
    }),
    profileCosmetics(user.id),
    mine ? db.inventory.findMany({ where: { userId: user.id, quantity: { gt: 0 } }, include: { item: true }, orderBy: { item: { type: "asc" } } }) : [],
    mine ? db.coinTransaction.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }) : [],
    mine ? spending(user.id) : null,
    isMod(viewer) ? db.ban.findFirst({ where: { userId: user.id, ...activeBan() }, select: { until: true, reason: true, by: { select: { username: true } } } }) : null,
    isMod(viewer) ? db.ban.count({ where: { userId: user.id } }) : 0,
  ]);

  const placed = await Promise.all(characters.map(async (c) => ({ ...c, place: await placeOf(c) })));
  return { ...user, style: readStyle(user.style), mine, insider, characters: placed.filter((c) => !c.isNpc), npcs: placed.filter((c) => c.isNpc), posts, ...worn, inventory, ledger, bought, ban, pastBans: bans - (ban ? 1 : 0) };
}
