import { ApiError } from "./api";
import { judgePin, pinsWaiting } from "./atlas/pins";
import { threadTurned } from "./comics/count";
import { comicsWaiting, judgeAd, judgePicture } from "./comics/desk";
import { judgeError } from "./comics/prizes";
import { publishRun, sendBackRun } from "./comics/runs";
import { db } from "./db";
import { award, payReview, REWARDS, settlePost } from "./economy";
import { backUp, hideFromDiscord } from "./forum";
import { fileProblems, readFile } from "./nemesis/file";
import { subjectInclude, subjectOf } from "./nemesis/nemesis";
import { queueChanged, threadChanged } from "./notify";
import { getIO, rooms } from "./realtime";
import { phoneWaiting } from "./phone/state";
import { settlePhone } from "./phone/accounts";
import { newFace } from "./phone/newsroom";
import { readSettings } from "./settings";
import type { Viewer } from "./roles";
import { readWeaknesses, weaknessKey, weaknessName, type Weakness } from "./powers";
import { toSheet } from "./sheet-diff";
import { eventLink, tellCause } from "./timeline/tell";
import { wantedPlayed } from "./wanted";

type Review = { targetType: "CHARACTER" | "POST" | "CODEX" | "TIMELINE_EVENT" | "THREAT_FILE" | "COMIC_RUN" | "COMIC_COVER" | "COMIC_AD" | "NO_PRIZE" | "MAP_PIN"; targetId: string; action: "APPROVE" | "DENY" | "RELEASE_COMMENT" | "HIDE_COMMENT"; comment?: string; seen?: Date };

export const audit = (moderatorId: string, r: { targetType: string; targetId: string; action: string; comment?: string | null }) =>
  db.moderationAction.create({ data: { moderatorId, targetType: r.targetType, targetId: r.targetId, action: r.action, comment: r.comment ?? null } });

/** Admins may clear their own work, because a new forum often has only one of them. Moderators may not. */
function assertNotOwn(viewer: Viewer, ownerId: string | null) {
  if (ownerId === viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Ask another moderator to review your own work.");
}

/** What a decision is called in the log. */
const DECISIONS = ["APPROVE", "DENY", "TIMELINE_EVENT_APPROVE", "TIMELINE_EVENT_DENY"] as const;

const alreadyHandled = () => new ApiError(409, "This one was already handled, or its author changed it while you were reading. Reload to see where it stands.");

/** Sheets, Codex drafts and events for the Time Stream wait here for a decision. Posts are up already: this sends one back to its author, or puts it up again. */
export async function review(viewer: Viewer, input: Review) {
  if (input.action === "RELEASE_COMMENT" || input.action === "HIDE_COMMENT") return releaseComment(viewer, input);
  const status = input.action === "APPROVE" ? ("APPROVED" as const) : ("DENIED" as const);
  const comment = input.comment ?? null;
  if (input.targetType === "NO_PRIZE") {
    // Whoever reported it hears what the verdict was in words of its own.
    const { reporterId } = await judgeError(viewer, input.targetId, status === "APPROVED" ? "VERIFIED" : "DECLINED", comment);
    return { status, coins: await payReview(viewer.id, `no-prize:${input.targetId}`, { ownerId: reporterId, again: false }) };
  }
  let owner: string | null;
  let title: string;
  let href: string;
  let earned = 0;
  // Pictures, ads and comics that are out already can be taken down too. That is not reading something new.
  let waited = true;
  let again = (await db.moderationAction.count({ where: { targetType: input.targetType, targetId: input.targetId, action: { in: [...DECISIONS] } } })) > 0;

  if (input.targetType === "CHARACTER") {
    const character = await db.character.findUnique({ where: { id: input.targetId }, include: { stats: true, abilities: true } });
    if (!character) throw new ApiError(404, "That character no longer exists.");
    assertNotOwn(viewer, character.userId);
    again ||= character.reviewedSheet !== null;
    // The first weaknesses anybody approves are free. A different set after that uses up their one change.
    const weaknesses = readWeaknesses(character.weaknesses);
    const swapped = status === "APPROVED" && character.weakTo !== null && weaknessKey(weaknesses) !== weaknessKey(character.weakTo as Weakness[]);
    // Only a pending row can change, so two moderators clicking at once cannot both succeed.
    const { count } = await db.character.updateMany({
      where: { id: character.id, droppedAt: null, moderationStatus: "PENDING", updatedAt: input.seen },
      data: { moderationStatus: status, approved: status === "APPROVED", claimedAs: status === "APPROVED" && !character.isNpc ? character.alias || character.name : undefined, modComment: comment, reviewedSheet: toSheet(character), ...(status === "APPROVED" && !character.isNpc && weaknesses.length > 0 && { weakTo: weaknesses }), ...(swapped && { weaknessSwaps: { increment: 1 } }) },
    });
    if (count === 0) throw alreadyHandled();
    if (swapped) await audit(viewer.id, { targetType: "CHARACTER", targetId: character.id, action: "SWAP_WEAKNESS", comment: `From ${(character.weakTo as Weakness[]).map(weaknessName).join(" and ")} to ${weaknesses.map(weaknessName).join(" and ")}` });
    owner = character.userId;
    title = character.name;
    href = `/characters/${character.id}`;
    // Supporting cast brings no coins, claims nobody's wish, and gets no phone. One that is turned down costs the trust that lets others go up by themselves.
    if (character.isNpc) {
      if (status === "DENIED") await db.user.update({ where: { id: owner }, data: { npcDeniedAt: new Date() } });
    } else if (status === "APPROVED") {
      await award(owner, REWARDS.characterApproved, `${character.name} approved`, `character:${character.id}:approved`);
      await wantedPlayed(character);
      await settlePhone(character.id);
      await newFace(character.id);
    }
  } else if (input.targetType === "POST") {
    const post = await db.post.findUnique({ where: { id: input.targetId }, include: { thread: { select: { id: true, title: true } }, author: { select: { role: true } } } });
    if (!post) throw new ApiError(404, "That post no longer exists.");
    if (post.author.role === "ADMIN" && viewer.role !== "ADMIN") throw new ApiError(403, "Only an admin can send back an admin’s post.");
    assertNotOwn(viewer, post.authorId);
    // A comment already released to the thread stays there unless this review replaces it.
    const released = post.modCommentPublic && (comment === null || comment === post.modComment);
    const kept = released ? {} : { modComment: comment, modCommentPublic: false };
    const { count } = await db.post.updateMany({ where: { id: post.id, moderationStatus: status === "DENIED" ? "APPROVED" : "DENIED", updatedAt: input.seen }, data: { moderationStatus: status, ...kept } });
    if (count === 0) throw alreadyHandled();
    owner = post.authorId;
    title = post.isOpening ? post.thread.title : `Your post in "${post.thread.title}"`;
    href = `/threads/${post.thread.id}#post-${post.id}`;
    if (status === "APPROVED") earned = await backUp(post);
    else {
      earned = await settlePost(post.id);
      if (post.isOpening) await hideFromDiscord(db, post.thread.id);
      await threadTurned(post.thread.id);
      threadChanged(post.thread.id);
    }
  } else if (input.targetType === "TIMELINE_EVENT") {
    const event = await db.timelineEvent.findUnique({ where: { id: input.targetId } });
    if (!event) throw new ApiError(404, "That event no longer exists.");
    assertNotOwn(viewer, event.authorId);
    const { count } = await db.timelineEvent.updateMany({ where: { id: event.id, moderationStatus: "PENDING", updatedAt: input.seen }, data: { moderationStatus: status, modComment: comment } });
    if (count === 0) throw alreadyHandled();
    owner = event.authorId;
    title = event.title;
    href = eventLink(event.id);
    if (status === "APPROVED") await tellCause(event);
  } else if (input.targetType === "THREAT_FILE") {
    const row = await db.threatFile.findUnique({ where: { id: input.targetId }, include: { character: { include: subjectInclude } } });
    if (!row) throw new ApiError(404, "That threat file no longer exists.");
    assertNotOwn(viewer, row.ownerId);
    // Their sheet may have changed since it was sent in.
    const [problem] = status === "APPROVED" ? fileProblems(readFile(row.file), subjectOf(row.character)) : [];
    if (problem) throw new ApiError(409, `This cannot be approved as it is. ${problem.message}`);
    const { count } = await db.threatFile.updateMany({ where: { id: row.id, moderationStatus: "PENDING", updatedAt: input.seen }, data: { moderationStatus: status, modComment: comment } });
    if (count === 0) throw alreadyHandled();
    owner = row.ownerId;
    title = `The threat file of ${row.character.alias || row.character.name}`;
    href = status === "DENIED" ? "/nemesis/build" : `/characters/${row.characterId}`;
    if (status === "DENIED") await db.user.update({ where: { id: owner }, data: { npcDeniedAt: new Date() } });
  } else if (input.targetType === "COMIC_RUN") {
    const run = await db.comicRun.findUnique({ where: { id: input.targetId }, select: { ownerId: true, title: true, status: true } });
    if (!run) throw new ApiError(404, "That comic no longer exists.");
    assertNotOwn(viewer, run.ownerId);
    if (status === "APPROVED") await publishRun(input.targetId, input.seen);
    else await sendBackRun(input.targetId, comment, input.seen);
    waited = run.status === "SUBMITTED";
    owner = run.ownerId;
    title = run.title;
    href = status === "APPROVED" ? `/comics/runs/${input.targetId}` : `/comics/runs/${input.targetId}/edit`;
  } else if (input.targetType === "COMIC_COVER" || input.targetType === "COMIC_AD") {
    const judge = input.targetType === "COMIC_COVER" ? judgePicture : judgeAd;
    const row = input.targetType === "COMIC_COVER" ? await db.comicPicture.findUnique({ where: { id: input.targetId }, select: { ownerId: true, moderationStatus: true } }) : await db.comicHouseAd.findUnique({ where: { id: input.targetId }, select: { moderationStatus: true, run: { select: { ownerId: true } } } });
    assertNotOwn(viewer, row ? ("run" in row ? row.run.ownerId : row.ownerId) : null);
    waited = row?.moderationStatus === "PENDING";
    ({ owner, title, href } = await judge(input.targetId, status, comment, input.seen));
  } else if (input.targetType === "MAP_PIN") {
    assertNotOwn(viewer, (await db.mapPin.findUnique({ where: { id: input.targetId }, select: { ownerId: true } }))?.ownerId ?? null);
    ({ owner, title, href } = await judgePin(input.targetId, status, comment, input.seen));
  } else {
    const entry = await db.codexEntry.findUnique({ where: { id: input.targetId } });
    if (!entry) throw new ApiError(404, "That entry no longer exists.");
    const { count } = await db.codexEntry.updateMany({ where: { id: entry.id, moderationStatus: "PENDING" }, data: { moderationStatus: status } });
    if (count === 0) throw alreadyHandled();
    owner = entry.importedById;
    title = entry.title;
    href = `/codex/${entry.id}`;
  }

  const logged = input.targetType === "TIMELINE_EVENT" ? `TIMELINE_EVENT_${input.action}` : input.targetType === "POST" && status === "APPROVED" ? "PUT_BACK" : input.action;
  const action = await audit(viewer.id, { ...input, action: logged });
  const coins = input.targetType === "POST" ? 0 : await payReview(viewer.id, action.id, { ownerId: owner, again, waited });
  if (owner && owner !== viewer.id) await tellOwner(owner, { targetType: input.targetType, targetId: input.targetId, status, title, comment: [comment, earned > 0 ? `You earned ${earned} coins.` : earned < 0 && `The ${-earned} coins it earned are on hold until it is up again.`].filter(Boolean).join("\n\n") || null, href });
  queueChanged();
  return { status, coins };
}

async function tellOwner(userId: string, r: { targetType: string; targetId: string; status: "APPROVED" | "DENIED"; title: string; comment: string | null; href: string }) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { settings: true } });
  // The saved notification always goes in, because a denial carries instructions. The setting controls the pop-up.
  const live = readSettings(user.settings).notifications.modApproval;
  if (live) getIO()?.to(rooms.user(userId)).emit("moderation:result", r);
  await db.notification.create({
    data: { userId, type: "MODERATION", title: r.status === "DENIED" ? `Needs changes: ${r.title}` : r.targetType === "POST" ? `Up again: ${r.title}` : `Approved: ${r.title}`, body: r.comment, href: r.href },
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

/** Keeps a thread at the top of its board. Locking one is in lib/threads/closing.ts. */
export async function pinThread(viewer: Viewer, threadId: string, pinned: boolean) {
  await db.thread.update({ where: { id: threadId }, data: { pinned } });
  await audit(viewer.id, { targetType: "THREAD", targetId: threadId, action: pinned ? "PIN" : "UNPIN" });
  threadChanged(threadId);
  return { pinned };
}

export async function pendingCounts() {
  const [characters, npcs, codex, immunities, events, phone, files, rack, scales, pins] = await Promise.all([
    db.character.count({ where: { moderationStatus: "PENDING", isNpc: false } }),
    db.character.count({ where: { moderationStatus: "PENDING", isNpc: true, droppedAt: null } }),
    db.codexEntry.count({ where: { moderationStatus: "PENDING" } }),
    db.immunity.count({ where: { status: { in: ["ASKED", "GRANTED"] } } }),
    db.timelineEvent.count({ where: { moderationStatus: "PENDING" } }),
    phoneWaiting(),
    db.threatFile.count({ where: { moderationStatus: "PENDING", character: { droppedAt: null } } }),
    comicsWaiting(),
    db.character.count({ where: { scaleAsk: { not: null }, droppedAt: null } }),
    pinsWaiting(),
  ]);
  return { characters, npcs, codex, immunities, events, phone, files, scales, pins, ...rack, total: characters + npcs + codex + immunities + events + phone + files + scales + pins + rack.comics + rack.comicArt + rack.noPrizes };
}
