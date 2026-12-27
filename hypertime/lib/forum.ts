import { ApiError } from "./api";
import { getBoard } from "./boards";
import { db } from "./db";
import { award, MILESTONE_REPLIES, payForWriting, REWARDS } from "./economy";
import { finishDraft } from "./drafts";
import { assertFonts } from "./font-shop";
import { notify, queueChanged, threadChanged } from "./notify";
import { readSettings } from "./settings";
import { isMod, type Viewer } from "./roles";
import type { Prisma } from "../generated/prisma/client";

export const PAGE_SIZE = 20;

/** Threads whose opening post is still in the queue show only to their author and moderators. */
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
  posts: { where: { isOpening: true }, take: 1, select: { moderationStatus: true, character: { select: { id: true, name: true, alias: true, portraitUrl: true } } } },
  encounters: { where: { status: "ACTIVE" }, take: 1, select: { id: true } },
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

/** Confirms the character is the author's own and approved for play. */
export async function assertSpeaker(authorId: string, characterId: string | null | undefined) {
  if (!characterId) return null;
  const character = await db.character.findFirst({ where: { id: characterId, userId: authorId }, include: { membership: true } });
  if (!character) throw new ApiError(404, "Choose one of your characters.");
  if (!character.approved) throw new ApiError(409, `${character.name} is not approved for play yet.`);
  return character;
}

const statusFor = (viewer: Viewer) => (isMod(viewer) ? ("APPROVED" as const) : ("PENDING" as const));

export async function createThread(
  viewer: Viewer,
  input: { title: string; category: string; content: string; characterId?: string | null; factionId?: string | null; themeSongUrl?: string | null },
) {
  const board = await getBoard(input.category);
  if (!board) throw new ApiError(422, "Choose a board.");
  const speaker = await assertSpeaker(viewer.id, input.characterId);
  if (board.inCharacter && !speaker) throw new ApiError(422, `Threads in ${board.name} are in character. Choose who is speaking, or post on an out-of-character board.`);
  if (input.factionId && speaker?.membership?.factionId !== input.factionId) throw new ApiError(403, "Only members of that faction can start a faction thread.");
  await assertFonts(viewer.id, input.content);

  const thread = await db.thread.create({
    data: {
      title: input.title,
      category: input.category,
      authorId: viewer.id,
      factionId: input.factionId ?? null,
      themeSongUrl: input.themeSongUrl ?? null,
      posts: { create: { authorId: viewer.id, characterId: speaker?.id ?? null, content: input.content, isOpening: true, moderationStatus: statusFor(viewer) } },
    },
    include: { posts: true },
  });
  await finishDraft(viewer.id, "new-thread");
  const post = thread.posts[0];
  if (post.moderationStatus === "APPROVED") await onPostApproved(post.id);
  else queueChanged();
  return { id: thread.id, status: post.moderationStatus };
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
    data: { threadId: thread.id, authorId: viewer.id, characterId: speaker?.id ?? null, content: input.content, parentId, moderationStatus: statusFor(viewer) },
  });
  await finishDraft(viewer.id, `thread:${thread.id}`);
  if (post.moderationStatus === "APPROVED") await onPostApproved(post.id);
  else {
    queueChanged();
    threadChanged(thread.id);
  }
  return { id: post.id, status: post.moderationStatus };
}

const MENTION = /(^|[^\w@/])@([A-Za-z0-9_-]{3,24})/g;
export const findMentions = (text: string) => [...new Set([...text.matchAll(MENTION)].map((m) => m[2].toLowerCase()))].slice(0, 10);

/** Everything that happens when a post becomes public: coins, the milestone, and telling people. Returns what its author earned. */
export async function onPostApproved(postId: string) {
  const post = await db.post.findUniqueOrThrow({
    where: { id: postId },
    include: { author: { select: { id: true, username: true } }, thread: { select: { id: true, title: true, authorId: true } }, parent: { select: { authorId: true } }, character: { select: { name: true } } },
  });
  const { thread } = post;
  await db.thread.update({ where: { id: thread.id }, data: { lastPostAt: new Date() } });
  const first = await award(post.authorId, REWARDS.postApproved, `Post approved in "${thread.title}"`, `post:${post.id}:approved`);
  const earned = (first ? REWARDS.postApproved : 0) + (await payForWriting(post, thread.title));

  if (!post.isOpening) {
    const replies = await db.post.count({ where: { threadId: thread.id, isOpening: false, moderationStatus: "APPROVED" } });
    if (replies >= MILESTONE_REPLIES) {
      const paid = await award(thread.authorId, REWARDS.threadMilestone, `"${thread.title}" reached ${MILESTONE_REPLIES} replies`, `thread:${thread.id}:milestone`);
      if (paid) await notify(thread.authorId, { type: "COINS", title: `Your thread reached ${MILESTONE_REPLIES} replies`, body: `"${thread.title}" earned you ${REWARDS.threadMilestone} coins.`, href: `/threads/${thread.id}` });
    }
  }

  const told = new Set([post.authorId]);
  const href = `/threads/${thread.id}#post-${post.id}`;
  const who = post.character?.name ?? post.author.username;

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
  }
  threadChanged(thread.id);
  return earned;
}

export async function editPost(viewer: Viewer, postId: string, content: string) {
  const post = await db.post.findUnique({ where: { id: postId }, include: { thread: { select: { locked: true, title: true } } } });
  if (!post) throw new ApiError(404, "That post does not exist.");
  if (post.authorId !== viewer.id) throw new ApiError(403, "You can only edit your own posts.");
  if (post.thread.locked && !isMod(viewer)) throw new ApiError(409, "This thread is locked.");
  await assertFonts(viewer.id, content, post.content);
  // An edit goes back through review. Otherwise approval would only cover the first draft.
  const updated = await db.post.update({
    where: { id: postId },
    data: { content, editedAt: new Date(), moderationStatus: statusFor(viewer), modComment: null, modCommentPublic: false, staleNotifiedAt: null },
  });
  await finishDraft(viewer.id, `edit:${postId}`);
  if (updated.moderationStatus === "PENDING") queueChanged();
  else await payForWriting(updated, post.thread.title);
  threadChanged(updated.threadId);
  return { id: updated.id, status: updated.moderationStatus };
}
