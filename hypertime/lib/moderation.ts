import { ApiError } from "./api";
import { db } from "./db";
import { award, REWARDS, settlePost } from "./economy";
import { onPostApproved } from "./forum";
import { queueChanged, threadChanged } from "./notify";
import { getIO, rooms } from "./realtime";
import { readSettings } from "./settings";
import type { Viewer } from "./roles";
import { readWeaknesses, weaknessKey, weaknessName, type Weakness } from "./powers";
import { toSheet } from "./sheet-diff";
import { wantedPlayed } from "./wanted";

type Review = { targetType: "CHARACTER" | "POST" | "CODEX" | "CARD_PICTURE"; targetId: string; action: "APPROVE" | "DENY" | "RELEASE_COMMENT" | "HIDE_COMMENT"; comment?: string; seen?: Date };

export const audit = (moderatorId: string, r: { targetType: string; targetId: string; action: string; comment?: string | null }) =>
  db.moderationAction.create({ data: { moderatorId, targetType: r.targetType, targetId: r.targetId, action: r.action, comment: r.comment ?? null } });

/** Admins may clear their own work, because a new forum often has only one of them. Moderators may not. */
function assertNotOwn(viewer: Viewer, ownerId: string | null) {
  if (ownerId === viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Ask another moderator to review your own work.");
}

const alreadyHandled = () => new ApiError(409, "This one was already handled, or its author changed it while you were reading. Reload to see where it stands.");

export async function review(viewer: Viewer, input: Review) {
  if (input.action === "RELEASE_COMMENT" || input.action === "HIDE_COMMENT") return releaseComment(viewer, input);
  const status = input.action === "APPROVE" ? ("APPROVED" as const) : ("DENIED" as const);
  const comment = input.comment ?? null;
  let owner: string | null;
  let title: string;
  let href: string;
  let earned = 0;

  if (input.targetType === "CHARACTER") {
    const character = await db.character.findUnique({ where: { id: input.targetId }, include: { stats: true, abilities: true } });
    if (!character) throw new ApiError(404, "That character no longer exists.");
    assertNotOwn(viewer, character.userId);
    // The first weaknesses anybody approves are free. A different set after that uses up their one change.
    const weaknesses = readWeaknesses(character.weaknesses);
    const swapped = status === "APPROVED" && character.weakTo !== null && weaknessKey(weaknesses) !== weaknessKey(character.weakTo as Weakness[]);
    // Only a pending row can change, so two moderators clicking at once cannot both succeed.
    const { count } = await db.character.updateMany({
      where: { id: character.id, moderationStatus: "PENDING", updatedAt: input.seen },
      data: { moderationStatus: status, approved: status === "APPROVED", claimedAs: status === "APPROVED" ? character.alias || character.name : undefined, modComment: comment, reviewedSheet: toSheet(character), ...(status === "APPROVED" && weaknesses.length > 0 && { weakTo: weaknesses }), ...(swapped && { weaknessSwaps: { increment: 1 } }) },
    });
    if (count === 0) throw alreadyHandled();
    if (swapped) await audit(viewer.id, { targetType: "CHARACTER", targetId: character.id, action: "SWAP_WEAKNESS", comment: `From ${(character.weakTo as Weakness[]).map(weaknessName).join(" and ")} to ${weaknesses.map(weaknessName).join(" and ")}` });
    owner = character.userId;
    title = character.name;
    href = `/characters/${character.id}`;
    if (status === "APPROVED") {
      await award(owner, REWARDS.characterApproved, `${character.name} approved`, `character:${character.id}:approved`);
      await wantedPlayed(character);
    }
  } else if (input.targetType === "POST") {
    const post = await db.post.findUnique({ where: { id: input.targetId }, include: { thread: { select: { id: true, title: true } } } });
    if (!post) throw new ApiError(404, "That post no longer exists.");
    assertNotOwn(viewer, post.authorId);
    // A comment already released to the thread stays there unless this review replaces it.
    const released = post.modCommentPublic && (comment === null || comment === post.modComment);
    const kept = released ? {} : { modComment: comment, modCommentPublic: false };
    const { count } = await db.post.updateMany({ where: { id: post.id, moderationStatus: "PENDING", updatedAt: input.seen }, data: { moderationStatus: status, ...kept } });
    if (count === 0) throw alreadyHandled();
    owner = post.authorId;
    title = post.isOpening ? post.thread.title : `Your post in "${post.thread.title}"`;
    href = `/threads/${post.thread.id}#post-${post.id}`;
    if (status === "APPROVED") earned = await onPostApproved(post.id);
    else {
      earned = await settlePost(post.id);
      threadChanged(post.thread.id);
    }
  } else if (input.targetType === "CARD_PICTURE") {
    const picture = await db.cardPicture.findUnique({ where: { id: input.targetId }, include: { character: { select: { id: true, name: true, alias: true, userId: true } } } });
    if (!picture) throw new ApiError(404, "That picture no longer exists.");
    assertNotOwn(viewer, picture.character.userId);
    const { count } = await db.cardPicture.updateMany({ where: { id: picture.id, moderationStatus: "PENDING" }, data: { moderationStatus: status, modComment: comment } });
    if (count === 0) throw alreadyHandled();
    owner = picture.character.userId;
    title = `A picture for ${picture.character.alias || picture.character.name}’s card`;
    href = `/characters/${picture.character.id}/card`;
    // A turned down picture means the next ones wait for a review again, however good their record was.
    if (status === "DENIED") await db.user.update({ where: { id: owner }, data: { pictureDeniedAt: new Date() } });
  } else {
    const entry = await db.codexEntry.findUnique({ where: { id: input.targetId } });
    if (!entry) throw new ApiError(404, "That entry no longer exists.");
    const { count } = await db.codexEntry.updateMany({ where: { id: entry.id, moderationStatus: "PENDING" }, data: { moderationStatus: status } });
    if (count === 0) throw alreadyHandled();
    owner = entry.importedById;
    title = entry.title;
    href = `/codex/${entry.id}`;
  }

  const action = await audit(viewer.id, input);
  await award(viewer.id, REWARDS.moderationAction, "Reviewed a submission", `moderation:${action.id}`);
  if (owner && owner !== viewer.id) await tellOwner(owner, { targetType: input.targetType, targetId: input.targetId, status, title, comment: [comment, earned > 0 ? `You earned ${earned} coins.` : earned < 0 && `The ${-earned} coins it earned are on hold until it is approved again.`].filter(Boolean).join("\n\n") || null, href });
  queueChanged();
  return { status };
}

async function tellOwner(userId: string, r: { targetType: string; targetId: string; status: "APPROVED" | "DENIED"; title: string; comment: string | null; href: string }) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { settings: true } });
  // The saved notification always goes in, because a denial carries instructions. The setting controls the pop-up.
  const live = readSettings(user.settings).notifications.modApproval;
  if (live) getIO()?.to(rooms.user(userId)).emit("moderation:result", r);
  await db.notification.create({
    data: { userId, type: "MODERATION", title: r.status === "APPROVED" ? `Approved: ${r.title}` : `Needs changes: ${r.title}`, body: r.comment, href: r.href },
  });
  getIO()?.to(rooms.user(userId)).emit("coins:changed");
}

async function releaseComment(viewer: Viewer, input: Review) {
  const post = await db.post.findUnique({ where: { id: input.targetId } });
  if (!post) throw new ApiError(404, "That post no longer exists.");
  const releasing = input.action === "RELEASE_COMMENT";
  const comment = input.comment ?? post.modComment;
  if (releasing && !comment) throw new ApiError(422, "Write a comment before releasing it.");
  await db.post.update({ where: { id: post.id }, data: { modComment: comment, modCommentPublic: releasing } });
  await audit(viewer.id, { ...input, comment });
  threadChanged(post.threadId);
  return { released: releasing, comment };
}

export async function setThreadFlags(viewer: Viewer, threadId: string, flags: { locked?: boolean; pinned?: boolean }) {
  const thread = await db.thread.update({ where: { id: threadId }, data: flags });
  if (flags.locked !== undefined) await audit(viewer.id, { targetType: "THREAD", targetId: threadId, action: flags.locked ? "LOCK" : "UNLOCK" });
  if (flags.pinned !== undefined) await audit(viewer.id, { targetType: "THREAD", targetId: threadId, action: flags.pinned ? "PIN" : "UNPIN" });
  threadChanged(threadId);
  return { locked: thread.locked, pinned: thread.pinned };
}

export async function pendingCounts() {
  const [characters, posts, codex, immunities, pictures] = await Promise.all([
    db.character.count({ where: { moderationStatus: "PENDING" } }),
    db.post.count({ where: { moderationStatus: "PENDING" } }),
    db.codexEntry.count({ where: { moderationStatus: "PENDING" } }),
    db.immunity.count({ where: { status: { in: ["ASKED", "GRANTED"] } } }),
    db.cardPicture.count({ where: { moderationStatus: "PENDING" } }),
  ]);
  return { characters, posts, codex, immunities, pictures, total: characters + posts + codex + immunities + pictures };
}
