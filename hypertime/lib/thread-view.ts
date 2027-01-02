import type { CombatLog } from "./combat-engine";
import type { BossLog } from "./nemesis/engine";
import type { SkirmishLog } from "./skirmish/engine";
import { directory, placeTag } from "./atlas/directory";
import { db } from "./db";
import { visibleThreads } from "./forum";
import { isMod, type Viewer } from "./roles";
import type { Prisma } from "../generated/prisma/client";

const postInclude = {
  author: { select: { id: true, username: true, avatarUrl: true, role: true } },
  // The rest of what a character shows is on their card: see cardsFor() in lib/cards/cards.ts.
  character: { select: { id: true, name: true, alias: true, portraitUrl: true, stats: true, isNpc: true, isSystemNpc: true, droppedAt: true } },
} satisfies Prisma.PostInclude;
type PostRow = Prisma.PostGetPayload<{ include: typeof postInclude }>;

/**
 * Decides what this viewer may see of one post. Writing that was sent back is visible to its
 * author and to moderators. A combat turn always shows its numbers, with the writing held back.
 */
function present(post: PostRow, viewer: Viewer | null) {
  const mine = post.authorId === viewer?.id;
  const privileged = mine || isMod(viewer);
  const approved = post.moderationStatus === "APPROVED";
  // Once a moderator releases their comment, everyone sees that comment, though still not the held writing.
  if (!approved && !privileged && post.kind !== "COMBAT" && !post.modCommentPublic) return null;

  const readable = approved || privileged;
  return {
    id: post.id,
    parentId: post.parentId,
    kind: post.kind,
    isOpening: post.isOpening,
    createdAt: post.createdAt,
    editedAt: post.editedAt,
    author: post.author,
    character: post.character,
    /** Written as somebody who has been erased since. */
    nobody: post.characterGone && !post.character,
    combatLog: post.combatLog as unknown as CombatLog | BossLog | SkirmishLog | null,
    content: readable ? post.content : "",
    /** Set when there is writing here that this viewer cannot read. */
    held: !readable && post.content.length > 0,
    status: post.moderationStatus,
    modComment: privileged || post.modCommentPublic ? post.modComment : null,
    modCommentPublic: post.modCommentPublic,
    mine,
  };
}
export type ThreadPost = NonNullable<ReturnType<typeof present>>;

export async function getThread(id: string, viewer: Viewer | null) {
  const thread = await db.thread.findFirst({
    where: { AND: [{ id }, visibleThreads(viewer)] },
    include: { author: { select: { id: true, username: true } }, lockedBy: { select: { username: true } }, spot: { select: { name: true } }, faction: { select: { slug: true, name: true, color: true } }, posts: { orderBy: { createdAt: "asc" }, include: postInclude } },
  });
  if (!thread) return null;
  const { posts: rows, spot, ...rest } = thread;
  const posts = rows.map((p) => present(p, viewer)).filter((p): p is ThreadPost => p !== null);
  const visible = new Set(posts.map((p) => p.id));
  return {
    ...rest,
    /** Where it is set, on the Atlas. */
    setting: placeTag(await directory(), thread.locationRegionId, spot?.name),
    // A reply whose parent this viewer cannot see still shows, at the top level.
    posts: posts.filter((p) => !p.parentId || !visible.has(p.parentId)).map((p) => ({ ...p, replies: posts.filter((r) => r.parentId === p.id) })),
  };
}
export type ThreadView = NonNullable<Awaited<ReturnType<typeof getThread>>>;
