import { activeBan } from "./ban-rules";
import { rosterSelect } from "./characters";
import { db } from "./db";
import { isMod, type Viewer } from "./roles";

export async function getProfile(username: string, viewer: Viewer | null) {
  const user = await db.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" } },
    select: { id: true, username: true, role: true, coins: true, avatarUrl: true, bio: true, themeSongUrl: true, createdAt: true, _count: { select: { posts: { where: { moderationStatus: "APPROVED" } }, threads: true } } },
  });
  if (!user) return null;
  const mine = viewer?.id === user.id;
  const insider = mine || isMod(viewer);

  const [characters, posts, banner, inventory, ledger, ban, bans] = await Promise.all([
    db.character.findMany({
      where: { userId: user.id, ...(!insider && { approved: true }) },
      orderBy: [{ approved: "desc" }, { stats: { total: "desc" } }],
      select: { ...rosterSelect, moderationStatus: true, approved: true, modComment: true },
    }),
    db.post.findMany({
      where: { authorId: user.id, moderationStatus: "APPROVED", thread: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, kind: true, isOpening: true, createdAt: true, character: { select: { name: true, alias: true } }, thread: { select: { id: true, title: true } } },
    }),
    db.inventory.findFirst({ where: { userId: user.id, equipped: true, item: { cosmeticType: "BANNER" } }, select: { art: true, item: { select: { design: true } } } }),
    mine ? db.inventory.findMany({ where: { userId: user.id, quantity: { gt: 0 } }, include: { item: true }, orderBy: { item: { type: "asc" } } }) : [],
    mine ? db.coinTransaction.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }) : [],
    isMod(viewer) ? db.ban.findFirst({ where: { userId: user.id, ...activeBan() }, select: { until: true, reason: true, by: { select: { username: true } } } }) : null,
    isMod(viewer) ? db.ban.count({ where: { userId: user.id } }) : 0,
  ]);

  // Ties share a place, so count only the characters strictly above.
  const placed = await Promise.all(
    characters.map(async (c) => ({ ...c, place: c.approved && c.stats ? 1 + (await db.characterStats.count({ where: { total: { gt: c.stats.total }, character: { approved: true } } })) : null })),
  );
  const design = banner?.item.design as { art?: string; position?: string } | undefined;
  const art = banner?.art ?? design?.art;
  const { coins, ...rest } = user;
  return { ...rest, coins, mine, insider, characters: placed, posts, banner: art ? { art, position: design?.position, custom: Boolean(banner?.art) } : null, inventory, ledger, ban, pastBans: bans - (ban ? 1 : 0) };
}
