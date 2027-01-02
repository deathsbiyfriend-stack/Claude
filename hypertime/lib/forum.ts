import { ApiError } from "./api";
import { directory } from "./atlas/directory";
import { checkSpot, seenIn } from "./atlas/presence";
import { getBoard } from "./boards";
import { beforeThreadGoes, threadTurned } from "./comics/count";
import { db, type Tx } from "./db";
import { award, coinsChanged, MILESTONE_REPLIES, REWARDS, settlePost, takeBack } from "./economy";
import { finishDraft } from "./drafts";
import { assertFonts } from "./font-shop";
import { notify, queueChanged, threadChanged } from "./notify";
import { newStory } from "./phone/newsroom";
import { readSettings } from "./settings";
import { isMod, type Viewer } from "./roles";
import { linkNext, mayContinue } from "./threads/closing";
import { tellWhoseTurn } from "./threads/turn-notices";
import type { Prisma } from "../generated/prisma/client";

export const PAGE_SIZE = 20;

/** Threads whose first post was sent back show only to their author and moderators. */
export function visibleThreads(viewer: Pick<Viewer, "id" | "role"> | null): Prisma.ThreadWhereInput {
  if (isMod(viewer)) return {};
  const approved: Prisma.ThreadWhereInput = { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } };
  return viewer ? { OR: [approved, { authorId: viewer.id }] } : approved;
}

export const threadListSelect = {
  id: true,
  title: true,
  category: true,
  locked: true,
  pinned: true,
  createdAt: true,
  lastPostAt: true,
  author: { select: { username: true, avatarUrl: true } },
  faction: { select: { slug: true, name: true, color: true } },
  posts: { where: { isOpening: true }, take: 1, select: { moderationStatus: true, character: { select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true } } } },
  encounters: { where: { OR: [{ status: "ACTIVE" }, { status: "CHALLENGED", kind: { in: ["BOSS", "SKIRMISH"] } }] }, orderBy: { createdAt: "desc" }, take: 1, select: { id: true, kind: true, status: true } },
  _count: { select: { posts: { where: { isOpening: false, moderationStatus: "APPROVED" } } } },
} satisfies Prisma.ThreadSelect;

export type ThreadListItem = Prisma.ThreadGetPayload<{ select: typeof threadListSelect }>;

export async function listThreads(viewer: Viewer | null, options: { category?: string; factionId?: string; authorId?: string; page?: number; pageSize?: number }) {
  const pageSize = options.pageSize ?? PAGE_SIZE;
  const page = Math.max(1, options.page ?? 1);
  const where: Prisma.ThreadWhereInput = {
    AND: [visibleThreads(viewer), { category: options.category, factionId: options.factionId, authorId: options.authorId }],
  };
  const [threads, total] = await Promise.all([
    db.thread.findMany({ where, orderBy: [{ pinned: "desc" }, { lastPostAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize, select: threadListSelect }),
    db.thread.count({ where }),
  ]);
  return { threads, total, page, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Confirms that the author may speak as this character: one of their own, one of their NPCs, or one of the forum's. */
export async function assertSpeaker(authorId: string, characterId: string | null | undefined) {
  if (!characterId) return null;
  const character = await db.character.findUnique({ where: { id: characterId }, include: { memberships: true } });
  if (character?.isNpc && !character.isSystemNpc && character.approved && character.userId !== authorId) throw new ApiError(403, `${character.name} is somebody else’s NPC, so only their player can write as them.`);
  if (!character || (character.userId !== authorId && !character.isSystemNpc)) throw new ApiError(404, "Choose one of your characters.");
  if (character.isNpc && character.droppedAt) throw new ApiError(400, `${character.name} has been deleted. Bring them back before you write as them.`);
  if (!character.approved) throw new ApiError(409, `${character.name} is not approved for play yet.`);
  return character;
}

export async function createThread(
  viewer: Viewer,
  input: { title: string; category: string; content: string; characterId?: string | null; factionId?: string | null; themeSongUrl?: string | null; /** The thread this one goes on from. */ continues?: string | null; /** Which unfinished writing this was. */ draft?: string; /** Where it is set. Left out, it is where its board is. */ locationRegionId?: string | null; locationPinId?: string | null },
) {
  const board = await getBoard(input.category);
  if (!board) throw new ApiError(422, "Choose a board.");
  const speaker = await assertSpeaker(viewer.id, input.characterId);
  if (board.inCharacter && !speaker) throw new ApiError(422, `Threads in ${board.name} are in character. Choose who is speaking, or post on an out-of-character board.`);
  // Everybody can write as one of the forum's NPCs, so that alone does not make them a member of anything.
  const member = speaker && (!speaker.isSystemNpc || isMod(viewer)) && speaker.memberships.some((m) => m.factionId === input.factionId);
  if (input.factionId && !member) throw new ApiError(403, "Only members of that faction can start a faction thread.");
  await assertFonts(viewer.id, input.content);
  const before = input.continues ? await mayContinue(viewer, input.continues) : null;
  const place = input.locationRegionId || input.locationPinId ? await checkSpot(await directory(), input.locationRegionId, input.locationPinId) : { regionId: input.locationRegionId === undefined ? board.locationRegionId : null, pinId: null };

  const thread = await db.thread.create({
    data: {
      title: input.title,
      category: input.category,
      authorId: viewer.id,
      factionId: input.factionId ?? null,
      themeSongUrl: input.themeSongUrl ?? null,
      locationRegionId: place.regionId,
      locationPinId: place.pinId,
      posts: { create: { authorId: viewer.id, characterId: speaker?.id ?? null, content: input.content, isOpening: true, moderationStatus: "APPROVED" } },
    },
    include: { posts: true },
  });
  await finishDraft(viewer.id, input.draft ?? "new-thread");
  await newStory(thread.id);
  if (before) await linkNext(viewer, before, thread);
  return { id: thread.id, coins: await onPosted(thread.posts[0].id) };
}

export async function createPost(viewer: Viewer, input: { threadId: string; content: string; characterId?: string | null; parentId?: string | null }) {
  const thread = await db.thread.findFirst({ where: { id: input.threadId, ...visibleThreads(viewer) }, select: { id: true, locked: true, category: true } });
  if (!thread) throw new ApiError(404, "That thread does not exist.");
  if (thread.locked && !isMod(viewer)) throw new ApiError(409, "This thread is locked.");
  const speaker = await assertSpeaker(viewer.id, input.characterId);
  await assertFonts(viewer.id, input.content);

  let parentId: string | null = null;
  if (input.parentId) {
    const parent = await db.post.findFirst({ where: { id: input.parentId, threadId: thread.id }, select: { id: true, parentId: true, isOpening: true } });
    if (!parent) throw new ApiError(404, "The post you are replying to does not exist.");
    // One level of nesting: a reply to a reply joins the same branch. Replying to the opener is just posting.
    parentId = parent.isOpening ? null : (parent.parentId ?? parent.id);
  }

  const post = await db.post.create({
    data: { threadId: thread.id, authorId: viewer.id, characterId: speaker?.id ?? null, content: input.content, parentId, moderationStatus: "APPROVED" },
  });
  await finishDraft(viewer.id, `thread:${thread.id}`);
  return { id: post.id, coins: await onPosted(post.id) };
}

const MENTION = /(^|[^\w@/])@([A-Za-z0-9_-]{3,24})/g;
export const findMentions = (text: string) => [...new Set([...text.matchAll(MENTION)].map((m) => m[2].toLowerCase()))].slice(0, 10);

/** Everything that happens when a post goes up: coins, the milestone, and telling people. Returns what its author earned. */
export async function onPosted(postId: string) {
  const post = await db.post.findUnique({
    where: { id: postId },
    include: { author: { select: { id: true, username: true } }, thread: { select: { id: true, title: true, authorId: true, locationRegionId: true } }, parent: { select: { authorId: true } }, character: { select: { name: true, alias: true } } },
  });
  // Its author deleted it in the same moment.
  if (!post) return 0;
  const { thread } = post;
  await db.thread.update({ where: { id: thread.id }, data: { lastPostAt: new Date() } });
  if (post.characterId) await seenIn(post.characterId, thread.locationRegionId);
  const earned = await settlePost(post.id);

  if (!post.isOpening) {
    const replies = await db.post.count({ where: { threadId: thread.id, isOpening: false, moderationStatus: "APPROVED" } });
    if (replies >= MILESTONE_REPLIES) {
      const paid = await award(thread.authorId, REWARDS.threadMilestone, `"${thread.title}" reached ${MILESTONE_REPLIES} replies`, `thread:${thread.id}:milestone`);
      if (paid) await notify(thread.authorId, { type: "COINS", title: `Your thread reached ${MILESTONE_REPLIES} replies`, body: `"${thread.title}" earned you ${REWARDS.threadMilestone} coins.`, href: `/threads/${thread.id}` });
    }
  }

  const told = new Set([post.authorId]);
  const href = `/threads/${thread.id}#post-${post.id}`;
  const who = post.character?.alias || post.character?.name || post.author.username;

  const mentions = findMentions(post.content);
  if (mentions.length > 0) {
    const users = await db.user.findMany({ where: { username: { in: mentions, mode: "insensitive" } }, select: { id: true, settings: true } });
    for (const user of users) {
      if (told.has(user.id) || !readSettings(user.settings).notifications.mentions) continue;
      told.add(user.id);
      await notify(user.id, { type: "REPLY", title: `${post.author.username} mentioned you`, body: thread.title, href });
    }
  }
  if (post.kind === "STORY" && !post.isOpening) {
    for (const id of [post.parent?.authorId, thread.authorId]) {
      if (!id || told.has(id)) continue;
      told.add(id);
      await notify(id, { type: "REPLY", title: `${who} replied`, body: thread.title, href });
    }
    if (post.characterId) await tellWhoseTurn(post, who, told);
  }
  await threadTurned(thread.id);
  threadChanged(thread.id);
  return earned;
}

/** Puts a post back up after a moderator sent it back. Nobody is told about it a second time, unless this is its first time up. */
export async function backUp(post: { id: string; threadId: string }) {
  if (!(await db.coinTransaction.findUnique({ where: { dedupeKey: `post:${post.id}:approved` }, select: { id: true } }))) return onPosted(post.id);
  const earned = await settlePost(post.id);
  await threadTurned(post.threadId);
  threadChanged(post.threadId);
  return earned;
}

/** Posts used to wait for a moderator. Whatever was still waiting when that changed goes up here, and pays like any other. */
export async function postWaiting() {
  const posts = await db.post.findMany({ where: { moderationStatus: "PENDING" }, orderBy: { createdAt: "asc" }, select: { id: true, authorId: true, threadId: true, thread: { select: { title: true } } } });
  for (const post of posts) {
    const { count } = await db.post.updateMany({ where: { id: post.id, moderationStatus: "PENDING" }, data: { moderationStatus: "APPROVED" } });
    if (count === 0) continue;
    const earned = await backUp(post);
    await notify(post.authorId, { type: "MODERATION", title: `Your post in "${post.thread.title}" is up`, body: `Posts no longer wait for a moderator.${earned > 0 ? ` This one earned you ${earned} coins.` : ""}`, href: `/threads/${post.threadId}#post-${post.id}` });
  }
  const pictures = await db.cardPicture.updateMany({ where: { moderationStatus: "PENDING" }, data: { moderationStatus: "APPROVED" } });
  if (posts.length + pictures.count > 0) queueChanged();
  return posts.length + pictures.count;
}

export async function editPost(viewer: Viewer, postId: string, content: string) {
  const post = await db.post.findUnique({ where: { id: postId }, include: { thread: { select: { locked: true, title: true } } } });
  if (!post) throw new ApiError(404, "That post does not exist.");
  if (post.authorId !== viewer.id) throw new ApiError(403, "You can only edit your own posts.");
  if (post.thread.locked && !isMod(viewer)) throw new ApiError(409, "This thread is locked.");
  await assertFonts(viewer.id, content, post.content);
  // One that was sent back goes up again with this, and the comment about it goes away.
  await db.post.update({ where: { id: postId }, data: { content, editedAt: new Date(), moderationStatus: "APPROVED", modComment: null, modCommentPublic: false } });
  await finishDraft(viewer.id, `edit:${postId}`);
  // What they cut goes back, and what they added is paid for.
  return { id: postId, coins: await backUp(post) };
}

/** Which posts go when this one does, or why it has to stay. */
type Removal = { ids: string[]; whole: boolean };
async function removal(tx: Tx, viewer: Viewer, post: { id: string; authorId: string; kind: string; isOpening: boolean; threadId: string; author: { role: string }; thread: { locked: boolean } }): Promise<Removal> {
  const mine = post.authorId === viewer.id;
  if (!mine && !isMod(viewer)) throw new ApiError(403, "You can only delete your own posts.");
  if (!mine && post.author.role === "ADMIN" && viewer.role !== "ADMIN") throw new ApiError(403, "Only an admin can remove an admin’s post.");
  if (post.thread.locked && !isMod(viewer)) throw new ApiError(409, "This thread is locked.");
  if (post.kind === "COMBAT") throw new ApiError(409, "This is a turn in a fight, and the fight counts on it. You can still edit the words.");
  if (!post.isOpening) return { ids: [post.id], whole: false };
  // The first post takes the thread with it, so nobody else's writing may be in there.
  const all = await tx.post.findMany({ where: { threadId: post.threadId }, select: { id: true, authorId: true, kind: true } });
  if (all.some((p) => p.authorId !== post.authorId)) throw new ApiError(409, `This starts the thread, and other people have written in it. ${mine ? "Deleting it would take their posts too. You can edit it, or lock the thread." : "Removing it would take their posts too. Remove theirs first, or lock the thread."}`);
  if (all.some((p) => p.kind === "COMBAT") || (await tx.encounter.count({ where: { threadId: post.threadId, status: { in: ["ACTIVE", "ENDED"] } } })) > 0) throw new ApiError(409, "There was a fight in this thread, so it stays. You can still edit this post.");
  return { ids: all.map((p) => p.id), whole: true };
}

/** Skeets takes his message about this thread down. If it comes back, he posts a new one. */
export const hideFromDiscord = (tx: Tx | typeof db, threadId: string) => tx.$executeRaw`
  UPDATE discord_posts SET key = 'gone:' || key
  WHERE key = ${`thread:${threadId}`}
    OR key IN (SELECT 'boss:' || b.id || part FROM boss_fights b JOIN encounters e ON e.id = b."encounterId", unnest(ARRAY[':call', ':board']) part WHERE e."threadId" = ${threadId}::uuid)
    OR key IN (SELECT 'skirmish:' || s.id || part FROM skirmishes s JOIN encounters e ON e.id = s."encounterId", unnest(ARRAY[':call', ':board']) part WHERE e."threadId" = ${threadId}::uuid)`;

const removable = { author: { select: { role: true, username: true } }, thread: { select: { id: true, title: true, authorId: true, category: true, locked: true } } } satisfies Prisma.PostInclude;

/** What these posts brought in, thread bonus included. The bonus only goes when its owner is the one whose replies are gone. */
async function broughtIn(tx: Tx, ids: string[], post: { authorId: string; isOpening: boolean; threadId: string; moderationStatus: string; thread: { authorId: string } }, whole: boolean) {
  const [{ _sum }, approvals, bonus, left] = await Promise.all([
    tx.post.aggregate({ where: { id: { in: ids } }, _sum: { paidCoins: true } }),
    tx.coinTransaction.aggregate({ where: { dedupeKey: { in: ids.map((id) => `post:${id}:approved`) } }, _sum: { amount: true } }),
    post.thread.authorId === post.authorId ? tx.coinTransaction.findUnique({ where: { dedupeKey: `thread:${post.threadId}:milestone` } }) : null,
    tx.post.count({ where: { threadId: post.threadId, isOpening: false, moderationStatus: "APPROVED", id: { notIn: ids } } }),
  ]);
  const lost = bonus && (whole || (post.moderationStatus === "APPROVED" && left < MILESTONE_REPLIES)) ? bonus : null;
  return { coins: (_sum.paidCoins ?? 0) + (approvals._sum.amount ?? 0), bonus: lost };
}

const fought = { encounter: { status: "ENDED", winnerId: { not: null } } } satisfies Prisma.CombatantWhereInput;
/** Characters somebody gave up earlier, who will have nothing left once these posts are gone. */
const nothingLeft = (tx: Tx, ids: string[]) =>
  tx.character.findMany({
    where: { droppedAt: { not: null }, posts: { some: { id: { in: ids } }, none: { id: { notIn: ids }, OR: [{ moderationStatus: "APPROVED" }, { kind: "COMBAT" }] } }, combatants: { none: fought } },
    select: { id: true, name: true, userId: true },
  });

/** What somebody should know before they delete a post. */
export async function beforeDelete(viewer: Viewer, postId: string) {
  return db.$transaction(async (tx) => {
    const post = await tx.post.findUnique({ where: { id: postId }, include: removable });
    if (!post) throw new ApiError(404, "That post is already gone.");
    const { ids, whole } = await removal(tx, viewer, post);
    const { coins, bonus } = await broughtIn(tx, ids, post, whole);
    const { coins: balance } = await tx.user.findUniqueOrThrow({ where: { id: post.authorId }, select: { coins: true } });
    const welcomes = await Promise.all((await nothingLeft(tx, ids)).map((c) => paidWelcome(tx, c.id)));
    return { whole, posts: ids.length, coins: coins + (bonus?.amount ?? 0) + welcomes.reduce((sum, n) => sum + n, 0), balance: post.authorId === viewer.id ? balance : null };
  });
}
export type BeforeDelete = Awaited<ReturnType<typeof beforeDelete>>;

/**
 * Deletes a post for good, and takes back every coin it brought in, spent or not. A reply leaves the answers to it where
 * they are. The first post takes the whole thread with it. Moderators can remove somebody else's, and have to say why.
 */
export async function deletePost(viewer: Viewer, postId: string, reason: string | null) {
  const done = await db.$transaction(async (tx) => {
    const { threadId } = (await tx.post.findUnique({ where: { id: postId }, select: { threadId: true } })) ?? {};
    // Locked before counting: a reply that comes in now waits, or is counted. Then every post, so that nothing can pay in between.
    if (threadId) await tx.$queryRaw`SELECT 1 FROM threads WHERE id = ${threadId}::uuid FOR UPDATE`;
    if (threadId) await tx.$queryRaw`SELECT 1 FROM posts WHERE "threadId" = ${threadId}::uuid ORDER BY id FOR UPDATE`;
    const post = await tx.post.findUnique({ where: { id: postId }, include: removable });
    if (!post) throw new ApiError(404, "That post is already gone.");
    const { ids, whole } = await removal(tx, viewer, post);
    const mine = post.authorId === viewer.id;
    if (!mine && !reason) throw new ApiError(422, "Say why you are removing it.", { reason: "Say why you are removing it." });
    const { thread } = post;
    const { coins, bonus } = await broughtIn(tx, ids, post, whole);
    const gaveUp = await nothingLeft(tx, ids);
    const what = whole ? `the thread "${thread.title}"` : `a post in "${thread.title}"`;
    await takeBack(tx, post.authorId, coins, mine ? `Deleted ${what}` : `A moderator removed ${what}`);
    if (bonus) {
      // Without its key, so that the thread can earn it again.
      await tx.coinTransaction.update({ where: { id: bonus.id }, data: { dedupeKey: null } });
      await takeBack(tx, post.authorId, bonus.amount, `"${thread.title}" is ${whole ? "gone" : `below ${MILESTONE_REPLIES} replies again`}`);
    }
    const issue = whole ? await beforeThreadGoes(tx, thread.id) : null;
    if (whole) {
      // First, while the fights in it can still be found.
      await hideFromDiscord(tx, thread.id);
      await tx.thread.delete({ where: { id: thread.id } });
      await issue?.settle();
    } else {
      await tx.post.delete({ where: { id: post.id } });
      // The newest one is gone, so the thread goes back to where the one before it was.
      const newest = await tx.post.findFirst({ where: { threadId: thread.id, moderationStatus: "APPROVED" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
      if (newest && post.createdAt > newest.createdAt) await tx.thread.update({ where: { id: thread.id }, data: { lastPostAt: newest.createdAt } });
    }
    let welcomes = 0;
    for (const character of gaveUp) welcomes += await returnWelcome(tx, character);
    if (!mine) await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "THREAD", targetId: thread.id, action: whole ? "REMOVE_THREAD" : "REMOVE_POST", comment: `${whole ? `"${thread.title}" by ${post.author.username}` : `By ${post.author.username}`}. ${reason}` } });
    return { authorId: post.authorId, mine, whole, thread, coins: coins + (bonus?.amount ?? 0) + welcomes, issue };
  });
  const { authorId, mine, whole, thread, coins, issue } = done;
  if (!whole) await threadTurned(thread.id);
  if (issue?.tell && issue.ownerId !== viewer.id) await notify(issue.ownerId, { type: "COMIC", title: `${issue.name} is gone`, body: `The thread "${thread.title}" was deleted, so it left your comic too.`, href: `/comics/runs/${issue.runId}/edit` });
  await finishDraft(viewer.id, `edit:${postId}`);
  if (coins > 0) coinsChanged(authorId);
  if (!mine) await notify(authorId, { type: "MODERATION", title: whole ? `Your thread "${thread.title}" was removed` : `Your post in "${thread.title}" was removed`, body: [reason, coins > 0 && `The ${coins} coins it earned went with it.`].filter(Boolean).join("\n\n"), href: whole ? `/boards/${thread.category}` : `/threads/${thread.id}` });
  threadChanged(thread.id);
  return { whole, coins, board: thread.category };
}

const forGood = { posts: { where: { OR: [{ moderationStatus: "APPROVED" }, { kind: "COMBAT" }] } }, combatants: { where: fought } } satisfies Prisma.CharacterCountOutputTypeSelect;

/**
 * The coins for a new character that would go back if its player gave it up now. Otherwise making characters and dropping
 * them again would pay better than writing. Whoever posted or fought as them at least once keeps the coins.
 */
export async function welcomeAtStake(tx: Tx | typeof db, characterId: string) {
  const character = await tx.character.findUnique({ where: { id: characterId }, select: { _count: { select: forGood } } });
  return !character || character._count.posts + character._count.combatants > 0 ? 0 : paidWelcome(tx, characterId);
}
/** What they still hold for this character being approved. */
async function paidWelcome(tx: Tx | typeof db, characterId: string) {
  const [paid, returned] = await Promise.all(["approved", "returned"].map((what) => tx.coinTransaction.findUnique({ where: { dedupeKey: `character:${characterId}:${what}` }, select: { amount: true } })));
  return returned ? 0 : (paid?.amount ?? 0);
}

/** Takes those coins back, once. Call it before the character itself is deleted. */
export async function returnWelcome(tx: Tx, character: { id: string; name: string; userId: string }) {
  const coins = await welcomeAtStake(tx, character.id);
  if (coins === 0) return 0;
  const { count } = await tx.coinTransaction.createMany({ data: [{ userId: character.userId, amount: -coins, reason: `${character.name} left without a single post`, dedupeKey: `character:${character.id}:returned` }], skipDuplicates: true });
  if (count > 0) await tx.user.update({ where: { id: character.userId }, data: { coins: { decrement: coins } } });
  return count > 0 ? coins : 0;
}
