import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import type { ModerationStatus, PulsePostVisibility } from "../../generated/prisma/enums";
import { ApiError } from "../api";
import { checkPlace } from "../atlas/places";
import { moveTo } from "../atlas/presence";
import { placeIdSchema } from "../atlas/schemas";
import { onShelf } from "../comics/access";
import { isLive } from "../comics/kinds";
import { db } from "../db";
import { visibleThreads } from "../forum";
import { queueChanged } from "../notify";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import { byPlace } from "../teams";
import type { Me } from "./accounts";
import { isGround, STORY_FONTS } from "./grounds";
import { normalizeHandle } from "./handles";
import { dropFiles, fileSelect, filesOf, usePhotos } from "./images";
import { note, unnote } from "./notes";
import { announcePost } from "./push";
import { readPhoneSwitches } from "./state";
import { faceSelect, pictureSelect, toFace, toPicture, type Attached, type CommentView, type Face, type PollView, type PostView, type ProfileView } from "./view";
import { cut, LIMITS, mentionsIn, POLL, tagsIn } from "./words";

const HOUR = 60 * 60_000;
export const PAGE = 15;
/** How many posts on the forum it takes before somebody is trusted, on the days that moderators read Pulse first. */
export const TRUSTED_POSTS = 20;

// ---- Who sees what

/** Nobody sees the characters of a player they blocked, or who blocked them. News desks cannot be blocked. */
export const notBlocked = (userId: string): Prisma.PhoneAccountWhereInput => ({ OR: [{ characterId: null }, { character: { user: { phoneBlocks: { none: { blockedId: userId } }, phoneBlockedBy: { none: { userId } } } } }] });
/** Friends follow each other. */
export const friendOf = (id: string): Prisma.PhoneAccountWhereInput => ({ followers: { some: { followerId: id } }, following: { some: { followingId: id } } });

/** A headline goes when the story behind it does: deleted, sent back, or taken off the Time Stream. */
const STILL_TRUE = { OR: [{ newsKey: null }, { newsKey: { startsWith: "face:" } }, { newsKey: { startsWith: "welcome:" } }, { thread: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } } }, { timelineEvent: { moderationStatus: "APPROVED" } }, { comicRun: onShelf(false) }] } satisfies Prisma.PulsePostWhereInput;
/** Your own, always. Of the others: what is up, and what is for everybody or for a friend like you. */
export const seenBy = (me: Pick<Me, "id" | "userId">): Prisma.PulsePostWhereInput => ({
  OR: [{ authorId: me.id }, { moderationStatus: "APPROVED", author: notBlocked(me.userId), AND: [STILL_TRUE], OR: [{ visibility: "PUBLIC", author: { isPrivate: false } }, { author: friendOf(me.id) }] }],
});
/** What anybody at all may see: for Discord, the front page and what is popular. */
export const PUBLIC_POSTS = { moderationStatus: "APPROVED", visibility: "PUBLIC", author: { isPrivate: false }, AND: [STILL_TRUE] } satisfies Prisma.PulsePostWhereInput;

/** Straight up, as on the rest of the forum. Only when an admin has asked for it does a moderator read first, and then not for people they trust. */
export async function startsAs(viewer: Pick<Viewer, "id" | "role">): Promise<ModerationStatus> {
  if (isMod(viewer) || !(await readPhoneSwitches()).readFirst) return "APPROVED";
  const denied = { moderationStatus: "DENIED" } as const;
  const [posts, ...turned] = await Promise.all([
    db.post.count({ where: { authorId: viewer.id, moderationStatus: "APPROVED" } }),
    db.pulsePost.count({ where: { writtenById: viewer.id, ...denied } }),
    db.pulseComment.count({ where: { author: { character: { userId: viewer.id } }, ...denied } }),
    db.pulseStatus.count({ where: { account: { character: { userId: viewer.id } }, ...denied } }),
  ]);
  return posts >= TRUSTED_POSTS && turned.every((n) => n === 0) ? "APPROVED" : "PENDING";
}

/** A comment that is up. What is under one that was taken down went with it. */
const UP = { moderationStatus: "APPROVED", deletedAt: null, OR: [{ parentId: null }, { parent: { moderationStatus: "APPROVED" } }] } satisfies Prisma.PulseCommentWhereInput;

// ---- Reading

const postInclude = (meId: string) =>
  ({
    author: { select: faceSelect },
    images: { orderBy: { place: "asc" }, select: pictureSelect },
    poll: { include: { options: { orderBy: { order: "asc" } }, votes: { where: { accountId: meId }, take: 1 } } },
    likes: { where: { accountId: meId }, take: 1 },
    thread: { select: { id: true, title: true, category: true, posts: { where: { isOpening: true }, take: 1, select: { moderationStatus: true } } } },
    timelineEvent: { select: { id: true, title: true, moderationStatus: true, era: { select: { name: true } } } },
    comicRun: { select: { id: true, title: true, status: true, codeRating: true, deletedAt: true } },
    place: { select: { name: true, slug: true, isHidden: true, world: { select: { key: true, name: true, parentKey: true } } } },
    _count: { select: { likes: true, comments: { where: UP } } },
  }) satisfies Prisma.PulsePostInclude;
type PostRow = Prisma.PulsePostGetPayload<{ include: ReturnType<typeof postInclude> }>;

function toPoll(poll: NonNullable<PostRow["poll"]>, mine: boolean): PollView {
  const closed = poll.expiresAt <= new Date();
  const vote = poll.votes[0]?.optionId ?? null;
  const open = closed || vote !== null || mine;
  return { id: poll.id, closesAt: poll.expiresAt.toISOString(), closed, mine: vote, total: poll.options.reduce((n, o) => n + o.voteCount, 0), options: poll.options.map((o) => ({ id: o.id, label: o.label, votes: open ? o.voteCount : null })) };
}
function attachedTo({ thread, timelineEvent, comicRun }: Pick<PostRow, "thread" | "timelineEvent" | "comicRun">): Attached | null {
  if (thread?.posts[0]?.moderationStatus === "APPROVED") return { kind: "thread", id: thread.id, title: thread.title, about: "A story on the boards", href: `/threads/${thread.id}` };
  if (timelineEvent?.moderationStatus === "APPROVED") return { kind: "event", id: timelineEvent.id, title: timelineEvent.title, about: `The Time Stream, ${timelineEvent.era.name}`, href: `/timeline#event-${timelineEvent.id}` };
  if (comicRun && !comicRun.deletedAt && isLive(comicRun.status) && comicRun.codeRating !== "ADULTS_ONLY") return { kind: "comic", id: comicRun.id, title: comicRun.title, about: "On the comic rack", href: `/comics/runs/${comicRun.id}` };
  return null;
}
const toPost = (p: PostRow, meId: string): PostView => ({
  id: p.id,
  author: toFace(p.author),
  text: p.content,
  at: p.createdAt.toISOString(),
  friends: p.visibility === "FRIENDS",
  images: p.images.map(toPicture),
  poll: p.poll && toPoll(p.poll, p.authorId === meId),
  attached: attachedTo(p),
  place: p.place && !p.place.isHidden ? { name: [p.place.name, p.place.world.parentKey && p.place.world.name !== p.place.name ? p.place.world.name : null].filter(Boolean).join(", "), href: `/maps/${p.place.world.key}/${p.place.slug}` } : null,
  likes: p._count.likes,
  liked: p.likes.length > 0,
  comments: p._count.comments,
  mine: p.authorId === meId,
  status: p.moderationStatus,
  comment: p.authorId === meId ? p.modComment : null,
});

export async function listPosts(me: Pick<Me, "id" | "userId">, where: Prisma.PulsePostWhereInput, before: string | null = null, take = PAGE) {
  const rows = await db.pulsePost.findMany({ where: { AND: [seenBy(me), where] }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: take + 1, ...(before && { cursor: { id: before }, skip: 1 }), include: postInclude(me.id) });
  return { posts: rows.slice(0, take).map((p) => toPost(p, me.id)), more: rows.length > take };
}
export const TABS = ["everyone", "following"] as const;
export const feed = (me: Me, tab: (typeof TABS)[number], before: string | null) => listPosts(me, tab === "following" ? { OR: [{ authorId: me.id }, { author: { followers: { some: { followerId: me.id } } } }] } : {}, before);

const gonePost = () => new ApiError(404, "That post is not on Pulse any more.");
export async function readPost(me: Me, id: string) {
  const row = await db.pulsePost.findFirst({ where: { id, ...(isMod(me.viewer) ? {} : seenBy(me)) }, include: postInclude(me.id) });
  if (!row) throw gonePost();
  return toPost(row, me.id);
}

/** How many posts, comments and likes there were in each of the last 24 hours. It draws the line at the top of Pulse. */
let beat: { at: number; hours: number[] } | null = null;
export async function heartbeat() {
  if (beat && Date.now() - beat.at < 60_000) return beat.hours;
  const rows = await db.$queryRaw<{ ago: number; n: number }[]>`
    SELECT floor(extract(epoch FROM (now() AT TIME ZONE 'UTC') - at) / 3600)::int AS ago, count(*)::int AS n FROM (
      SELECT "createdAt" AS at FROM pulse_posts WHERE "moderationStatus" = 'APPROVED' AND "createdAt" > (now() AT TIME ZONE 'UTC') - interval '1 day'
      UNION ALL SELECT "createdAt" FROM pulse_comments WHERE "moderationStatus" = 'APPROVED' AND "createdAt" > (now() AT TIME ZONE 'UTC') - interval '1 day'
      UNION ALL SELECT "createdAt" FROM pulse_likes WHERE "createdAt" > (now() AT TIME ZONE 'UTC') - interval '1 day') AS x GROUP BY 1`;
  const hours = Array.from({ length: 24 }, (_, i) => rows.find((r) => Math.max(0, r.ago) === 23 - i)?.n ?? 0);
  beat = { at: Date.now(), hours };
  return hours;
}

// ---- Writing

const photo = z.object({ id: z.uuid(), focalX: z.number().min(0).max(1).optional(), focalY: z.number().min(0).max(1).optional(), alt: z.string().trim().max(200).optional() });
const visibility = z.enum(["PUBLIC", "FRIENDS"]).default("PUBLIC");
export const postSchema = z
  .object({
    content: z.string().trim().max(LIMITS.post, `A post can be at most ${LIMITS.post} characters.`).default(""),
    images: z.array(photo).max(LIMITS.images, `At most ${LIMITS.images} pictures.`).default([]),
    visibility,
    poll: z
      .object({
        options: z.array(z.string().trim().min(1, "Every answer needs some words.").max(LIMITS.option, `An answer can be at most ${LIMITS.option} characters.`)).min(POLL.minOptions, "A poll needs at least two answers.").max(POLL.maxOptions, "A poll can have at most four answers."),
        days: z.number().int().min(POLL.minDays, "A poll runs for 1 to 7 days.").max(POLL.maxDays, "A poll runs for 1 to 7 days."),
      })
      .refine((p) => new Set(p.options.map((o) => o.toLowerCase())).size === p.options.length, "Two answers are the same.")
      .nullish(),
    threadId: z.uuid().nullish(),
    timelineEventId: z.uuid().nullish(),
    /** Where they are as they write this, on the Atlas. */
    locationRegionId: placeIdSchema,
    /** And the map says so too. */
    move: z.boolean().default(false),
  })
  .refine((p) => p.content || p.images.length > 0 || p.poll || p.threadId || p.timelineEventId, "Write something first.")
  .refine((p) => !p.poll || p.images.length === 0, "A post can have a poll, or pictures or a video, not both.")
  .refine((p) => !(p.threadId && p.timelineEventId), "A post can point to one thing.");
export const commentSchema = z.object({ content: z.string().trim().max(LIMITS.comment, `A comment can be at most ${LIMITS.comment} characters.`).default(""), image: photo.nullish(), /** The comment it answers, when it is not the post itself. */ answers: z.uuid().nullish() }).refine((c) => c.content || c.image, "Write something first.");
export const statusSchema = z.object({ content: z.string().trim().max(LIMITS.status, `A story can be at most ${LIMITS.status} characters.`).default(""), image: photo.nullish(), visibility, ground: z.string().refine(isGround, "Choose a colour.").nullish(), font: z.enum(STORY_FONTS).nullish() }).refine((c) => c.content || c.image, "Write something first.");

const slowDown = (me: Me, what: string, most: number) => {
  if (!takeToken(`phone-${what}:${me.userId}`, most, 10 * 60_000)) throw new ApiError(429, "That is a lot in ten minutes. Give it a moment.");
};
/** Only a news desk's posts can be written by somebody who is not the player of the character. */
export async function createPost(me: Me, input: z.output<typeof postSchema>): Promise<PostView> {
  slowDown(me, "post", 20);
  if (input.threadId && !(await db.thread.count({ where: { id: input.threadId, ...visibleThreads(null) } }))) throw new ApiError(422, "That thread does not exist.");
  if (input.timelineEventId && !(await db.timelineEvent.count({ where: { id: input.timelineEventId, moderationStatus: "APPROVED" } }))) throw new ApiError(422, "That event is not on the Time Stream.");
  await checkPlace(input.locationRegionId);
  const status = await startsAs(me.viewer);
  const { id } = await db.$transaction(async (tx) => {
    const post = await tx.pulsePost.create({
      data: {
        authorId: me.id, writtenById: me.userId, content: input.content, visibility: input.visibility, tags: tagsIn(input.content), threadId: input.threadId, timelineEventId: input.timelineEventId, locationRegionId: input.locationRegionId, moderationStatus: status,
        ...(input.poll && { poll: { create: { expiresAt: new Date(Date.now() + input.poll.days * 24 * HOUR), options: { create: input.poll.options.map((label, order) => ({ label, order })) } } } }),
      },
    });
    await usePhotos(tx, me, input.images, { postId: post.id });
    return post;
  });
  // A news desk is nowhere, and has nobody to move.
  if (input.move && input.locationRegionId && me.characterId) await moveTo(me.viewer, me.characterId, { regionId: input.locationRegionId });
  if (status === "APPROVED") await published(id);
  else queueChanged();
  return readPost(me, id);
}

/** Everybody who was named hears about it, unless they could not read it anyway. */
async function tellNamed(text: string, author: { id: string; name: string }, visible: PulsePostVisibility, payload: { postId: string; commentId?: string }, /** Heard about it already. */ told: string[] = []) {
  const handles = mentionsIn(text);
  if (handles.length === 0) return;
  const owner = (await db.phoneAccount.findUnique({ where: { id: author.id }, select: { isPrivate: true, character: { select: { userId: true } } } }))!;
  const friendsOnly = visible === "FRIENDS" || owner.isPrivate;
  const named = await db.phoneAccount.findMany({ where: { handleNorm: { in: handles }, id: { notIn: [author.id, ...told] }, ...(owner.character && { AND: [notBlocked(owner.character.userId)] }), ...(friendsOnly && friendOf(author.id)) }, select: { id: true } });
  for (const { id } of named) await note(id, { type: "MENTION", actorId: author.id, aboutId: payload.commentId ?? payload.postId, payload: { ...payload, text: cut(text, 120) } });
}

/** Runs once, when a post first goes up: straight away, or when a moderator lets it. */
export async function published(postId: string) {
  const post = await db.pulsePost.findUniqueOrThrow({ where: { id: postId }, include: { author: { select: { id: true, displayName: true, isPrivate: true } } } });
  if (post.visibility === "PUBLIC" && !post.author.isPrivate) announcePost(post);
  await tellNamed(post.content, { id: post.authorId, name: post.author.displayName }, post.visibility, { postId });
}

export async function deletePost(me: Me, id: string) {
  const post = await db.pulsePost.findFirst({ where: { id, authorId: me.id }, select: { images: { select: fileSelect }, comments: { select: { image: { select: fileSelect } } } } });
  if (!post) throw gonePost();
  await db.pulsePost.delete({ where: { id } });
  await db.phoneNotification.deleteMany({ where: { aboutId: id, type: { in: ["LIKE", "COMMENT", "REPLY", "MENTION"] } } });
  await dropFiles(filesOf([...post.images, ...post.comments.flatMap((c) => c.image ?? [])]));
}

const openPost = async (me: Me, id: string) => {
  const post = await db.pulsePost.findFirst({ where: { id, moderationStatus: "APPROVED", ...seenBy(me) }, select: { id: true, authorId: true, content: true, visibility: true } });
  if (!post) throw gonePost();
  return post;
};

/** Likes it, or takes that back. `on` says which, so that a slow connection and two taps cannot end up the wrong way round. */
export async function likePost(me: Me, id: string, on?: boolean) {
  const post = await openPost(me, id);
  const key = { postId_accountId: { postId: id, accountId: me.id } };
  const want = on ?? !(await db.pulseLike.findUnique({ where: key }));
  if (want) {
    const { count } = await db.pulseLike.createMany({ data: [{ postId: id, accountId: me.id }], skipDuplicates: true });
    if (count > 0) await note(post.authorId, { type: "LIKE", actorId: me.id, aboutId: id, payload: { postId: id, text: cut(post.content, 80) } });
  } else {
    await db.pulseLike.deleteMany({ where: { postId: id, accountId: me.id } });
    await unnote(post.authorId, "LIKE", me.id, id);
  }
  return { liked: want, likes: await db.pulseLike.count({ where: { postId: id } }) };
}

export async function vote(me: Me, pollId: string, optionId: string) {
  const poll = await db.pulsePoll.findUnique({ where: { id: pollId }, include: { options: { select: { id: true } } } });
  if (!poll) throw new ApiError(404, "That poll does not exist.");
  await openPost(me, poll.postId);
  if (poll.expiresAt <= new Date()) throw new ApiError(409, "This poll is closed.");
  if (!poll.options.some((o) => o.id === optionId)) throw new ApiError(422, "Choose one of the answers.");
  await db.$transaction(async (tx) => {
    // The key is one vote for each account, so of two taps at once only the first gets here.
    const { count } = await tx.pulsePollVote.createMany({ data: [{ pollId, optionId, accountId: me.id }], skipDuplicates: true });
    if (count === 0) throw new ApiError(409, "You have already voted.");
    await tx.pulsePollOption.update({ where: { id: optionId }, data: { voteCount: { increment: 1 } } });
  });
  return (await readPost(me, poll.postId)).poll!;
}

// ---- Comments

const commentInclude = { author: { select: faceSelect }, image: { select: pictureSelect }, answers: { select: { id: true, author: { select: faceSelect } } } } satisfies Prisma.PulseCommentInclude;
type CommentRow = Prisma.PulseCommentGetPayload<{ include: typeof commentInclude }>;
/** Who wrote a comment that was taken away is nobody's business any more. */
const NOBODY_LEFT: Face = { id: "", handle: "", name: "Somebody", avatar: null, verified: false, desk: false, live: false };
const toComment = (c: CommentRow, meId: string, replies: CommentRow[] = [], all = 0): CommentView => {
  const gone = c.deletedAt !== null;
  const mine = !gone && c.authorId === meId;
  return {
    id: c.id, postId: c.postId, author: gone ? NOBODY_LEFT : toFace(c.author), text: c.content, image: c.image && toPicture(c.image), at: c.createdAt.toISOString(), mine, status: c.moderationStatus, comment: mine ? c.modComment : null,
    parentId: c.parentId, answers: c.answers && c.answers.id !== c.parentId ? toFace(c.answers.author) : null, gone,
    replies: replies.map((r) => toComment(r, meId)), more: Math.max(0, all - replies.length),
  };
};
const COMMENTS = 40;
/** Answers that are shown with a comment, and then how many come at a time. */
const REPLIES = { first: 2, page: 20 } as const;
const readable = (me: Me) => ({ OR: [{ authorId: me.id }, { moderationStatus: "APPROVED", author: notBlocked(me.userId) }] }) satisfies Prisma.PulseCommentWhereInput;
const oldestFirst = [{ createdAt: "asc" }, { id: "asc" }] satisfies Prisma.PulseCommentOrderByWithRelationInput[];

export async function listComments(me: Me, postId: string, after: string | null) {
  await readPost(me, postId);
  const under = { deletedAt: null, ...readable(me) };
  const rows = await db.pulseComment.findMany({
    where: { postId, parentId: null, AND: [readable(me), { OR: [{ deletedAt: null }, { replies: { some: under } }] }] },
    orderBy: oldestFirst,
    take: COMMENTS + 1,
    ...(after && { cursor: { id: after }, skip: 1 }),
    include: { ...commentInclude, replies: { where: under, orderBy: oldestFirst, take: REPLIES.first, include: commentInclude }, _count: { select: { replies: { where: under } } } },
  });
  return { comments: rows.slice(0, COMMENTS).map((c) => toComment(c, me.id, c.replies, c._count.replies)), more: rows.length > COMMENTS };
}
/** The answers to a comment that did not come with it. */
export async function listReplies(me: Me, id: string, after: string | null) {
  const parent = await db.pulseComment.findFirst({ where: { id, parentId: null, ...readable(me) }, select: { postId: true } });
  if (!parent) throw goneComment();
  await readPost(me, parent.postId);
  const rows = await db.pulseComment.findMany({ where: { parentId: id, deletedAt: null, ...readable(me) }, orderBy: oldestFirst, take: REPLIES.page + 1, ...(after && { cursor: { id: after }, skip: 1 }), include: commentInclude });
  return { replies: rows.slice(0, REPLIES.page).map((c) => toComment(c, me.id)), more: rows.length > REPLIES.page };
}

const goneComment = () => new ApiError(404, "That comment is gone.");
export async function addComment(me: Me, postId: string, input: z.output<typeof commentSchema>) {
  slowDown(me, "comment", 40);
  await openPost(me, postId);
  const target = input.answers ? await db.pulseComment.findFirst({ where: { id: input.answers, postId, AND: [UP, { author: notBlocked(me.userId) }] }, select: { id: true, parentId: true } }) : null;
  if (input.answers && !target) throw goneComment();
  const status = await startsAs(me.viewer);
  const row = await db.$transaction(async (tx) => {
    // Only one deep, or a long talk would end up as a column of single letters on the right.
    const c = await tx.pulseComment.create({ data: { postId, authorId: me.id, content: input.content, moderationStatus: status, answersId: target?.id, parentId: target && (target.parentId ?? target.id) } });
    if (input.image) await usePhotos(tx, me, [input.image], { commentId: c.id });
    return tx.pulseComment.findUniqueOrThrow({ where: { id: c.id }, include: commentInclude });
  });
  if (status === "APPROVED") await commentUp(row.id);
  else queueChanged();
  return toComment(row, me.id);
}
export async function commentUp(id: string) {
  const c = await db.pulseComment.findUniqueOrThrow({ where: { id }, include: { author: { select: { displayName: true } }, answers: { select: { authorId: true } }, post: { select: { id: true, authorId: true, visibility: true } } } });
  const told = { actorId: c.authorId, aboutId: c.post.id, payload: { postId: c.post.id, commentId: id, text: cut(c.content, 120) || "Sent a picture" } };
  const asked = c.answers?.authorId;
  if (asked) await note(asked, { type: "REPLY", ...told });
  // Somebody who answered you under your own post is one thing to hear about, not two.
  if (c.post.authorId !== asked) await note(c.post.authorId, { type: "COMMENT", ...told });
  await tellNamed(c.content, { id: c.authorId, name: c.author.displayName }, c.post.visibility, { postId: c.post.id, commentId: id }, asked ? [asked] : []);
}
/** Yours, or one under a post of yours. Other people's answers to it stay, under a gap. */
export async function deleteComment(me: Me, id: string) {
  const c = await db.pulseComment.findFirst({ where: { id, deletedAt: null, OR: [{ authorId: me.id }, { post: { authorId: me.id } }] }, select: { parentId: true, image: { select: fileSelect }, _count: { select: { replies: true } } } });
  if (!c) throw goneComment();
  if (c._count.replies > 0) await db.$transaction([db.pulseImage.deleteMany({ where: { commentId: id } }), db.pulseComment.update({ where: { id }, data: { content: "", deletedAt: new Date() } })]);
  else {
    await db.pulseComment.delete({ where: { id } });
    // The last answer under a gap takes the gap with it.
    if (c.parentId) await db.pulseComment.deleteMany({ where: { id: c.parentId, deletedAt: { not: null }, replies: { none: {} } } });
  }
  if (c.image) await dropFiles(filesOf([c.image]));
}

// ---- People

/** The account behind a handle. Somebody who is blocked, either way, is not there. */
export async function findAccount(me: Pick<Me, "userId">, handle: string) {
  const norm = normalizeHandle(handle);
  const account = norm && (await db.phoneAccount.findFirst({ where: { handleNorm: norm, closedAt: null }, select: { ...faceSelect, character: { select: { portraitUrl: true, userId: true } } } }));
  if (!account) throw new ApiError(404, `Nobody on Pulse is called @${handle.replace(/^@/, "").slice(0, 40)}.`);
  const userId = account.character?.userId ?? null;
  const blocks = userId ? await db.phoneBlock.findMany({ where: { OR: [{ userId: me.userId, blockedId: userId }, { userId, blockedId: me.userId }] } }) : [];
  return { ...account, userId, iBlocked: blocks.some((b) => b.userId === me.userId), blockedMe: blocks.some((b) => b.userId !== me.userId) };
}

export async function profile(me: Me, handle: string): Promise<ProfileView> {
  const found = await findAccount(me, handle);
  const id = found.id;
  const [row, posts, mutuals, status, follows] = await Promise.all([
    db.phoneAccount.findUniqueOrThrow({ where: { id }, select: { bio: true, createdAt: true, isPrivate: true, character: { select: { id: true, name: true, alias: true, memberships: { orderBy: byPlace, take: 1, select: { faction: { select: { name: true, slug: true, color: true } } } } } }, _count: { select: { followers: true, following: true } } } }),
    db.pulsePost.count({ where: { authorId: id, moderationStatus: "APPROVED" } }),
    db.pulseFollow.count({ where: { followerId: id, following: { following: { some: { followingId: id } } } } }),
    db.pulseStatus.count({ where: { accountId: id, moderationStatus: "APPROVED", expiresAt: { gt: new Date() } } }),
    db.pulseFollow.findMany({ where: { OR: [{ followerId: me.id, followingId: id }, { followerId: id, followingId: me.id }] } }),
  ]);
  const following = follows.some((f) => f.followerId === me.id);
  const followsMe = follows.some((f) => f.followingId === me.id);
  const mine = id === me.id;
  if (found.blockedMe && !found.iBlocked) throw new ApiError(404, `@${found.handle} is not available to you.`);
  return {
    face: toFace(found), bio: row.bio ?? "", since: row.createdAt.toISOString(),
    character: row.character && { id: row.character.id, name: row.character.alias || row.character.name },
    team: row.character?.memberships[0]?.faction ?? null,
    counts: { posts, followers: row._count.followers, following: row._count.following, mutuals },
    mine, following, followsMe, blocked: found.iBlocked, closed: row.isPrivate && !mine && !(following && followsMe), hasStatus: status > 0,
  };
}

export const PROFILE_TABS = ["posts", "replies", "media", "likes"] as const;
export async function profileTab(me: Me, handle: string, tab: (typeof PROFILE_TABS)[number], before: string | null) {
  const { id } = await findAccount(me, handle);
  if (tab === "likes") return listPosts(me, { likes: { some: { accountId: id } } }, before);
  if (tab !== "replies") return listPosts(me, { authorId: id, ...(tab === "media" && { images: { some: {} } }) }, before);
  const rows = await db.pulseComment.findMany({ where: { authorId: id, deletedAt: null, post: seenBy(me), ...(id === me.id ? {} : { AND: [UP], author: notBlocked(me.userId) }) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE + 1, ...(before && { cursor: { id: before }, skip: 1 }), include: { ...commentInclude, post: { select: { author: { select: { handle: true } } } } } });
  return { replies: rows.slice(0, PAGE).map((c) => ({ ...toComment(c, me.id), to: (c.answers ?? c.post).author.handle })), more: rows.length > PAGE };
}

export async function follow(me: Me, handle: string, on?: boolean) {
  const them = await findAccount(me, handle);
  if (them.id === me.id) throw new ApiError(422, "You cannot follow yourself.");
  const key = { followerId_followingId: { followerId: me.id, followingId: them.id } };
  const want = on ?? !(await db.pulseFollow.findUnique({ where: key }));
  if (want) {
    if (them.iBlocked || them.blockedMe) throw new ApiError(403, them.iBlocked ? `You blocked @${them.handle}. Unblock them first.` : `@${them.handle} is not available to you.`);
    slowDown(me, "follow", 60);
    const { count } = await db.pulseFollow.createMany({ data: [{ followerId: me.id, followingId: them.id }], skipDuplicates: true });
    if (count > 0) await note(them.id, { type: "FOLLOW", actorId: me.id });
  } else {
    await db.pulseFollow.deleteMany({ where: { followerId: me.id, followingId: them.id } });
    await unnote(them.id, "FOLLOW", me.id, null);
  }
  return { following: want, mutual: want && (await db.pulseFollow.count({ where: { followerId: them.id, followingId: me.id } })) > 0 };
}

export const CIRCLES = ["followers", "following", "mutuals"] as const;
export async function circle(me: Me, handle: string, which: (typeof CIRCLES)[number]): Promise<Face[]> {
  const { id } = await findAccount(me, handle);
  const where: Prisma.PhoneAccountWhereInput = which === "followers" ? { following: { some: { followingId: id } } } : which === "following" ? { followers: { some: { followerId: id } } } : friendOf(id);
  return (await db.phoneAccount.findMany({ where: { AND: [where, notBlocked(me.userId)], closedAt: null }, orderBy: { displayName: "asc" }, take: 200, select: faceSelect })).map(toFace);
}

/** Between players. Whoever is behind this character can no longer reach any of yours, with any of theirs. */
export async function block(me: Me, handle: string, on: boolean) {
  const them = await findAccount(me, handle);
  if (!them.userId) throw new ApiError(422, "You cannot block a news desk. Unfollow it instead.");
  if (them.userId === me.userId) throw new ApiError(422, "That is one of your own characters.");
  if (!on) await db.phoneBlock.deleteMany({ where: { userId: me.userId, blockedId: them.userId } });
  else {
    await db.phoneBlock.createMany({ data: [{ userId: me.userId, blockedId: them.userId }], skipDuplicates: true });
    const [mine, theirs] = await Promise.all([me.userId, them.userId].map(async (userId) => (await db.phoneAccount.findMany({ where: { character: { userId } }, select: { id: true } })).map((a) => a.id)));
    await db.pulseFollow.deleteMany({ where: { OR: [{ followerId: { in: mine }, followingId: { in: theirs } }, { followerId: { in: theirs }, followingId: { in: mine } }] } });
  }
  return { blocked: on };
}

// ---- Finding things

const words = (q: string) => ({ contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });
const reachable = (me: Me): Prisma.PhoneAccountWhereInput => ({ closedAt: null, id: { not: me.id }, AND: [notBlocked(me.userId)] });

/** People to write to, friends first. */
export async function contacts(me: Me, q: string): Promise<Face[]> {
  const name = q.trim().replace(/^@/, "");
  const [rows, known] = await Promise.all([
    db.phoneAccount.findMany({ where: { ...reachable(me), ...(name && { OR: [{ handle: words(name) }, { displayName: words(name) }, { character: { name: words(name) } }] }) }, orderBy: { displayName: "asc" }, take: 300, select: faceSelect }),
    db.pulseFollow.findMany({ where: { followerId: me.id }, select: { followingId: true } }),
  ]);
  const mine = new Set(known.map((k) => k.followingId));
  return rows.map(toFace).sort((a, b) => Number(a.desk) - Number(b.desk) || Number(mine.has(b.id)) - Number(mine.has(a.id)));
}

async function popular(me: Me, most = 10) {
  // A quiet day should not leave the page empty, so then it looks at the whole week.
  for (const hours of [24, 7 * 24]) {
    const rows = await db.pulsePost.findMany({ where: { AND: [PUBLIC_POSTS, seenBy(me)], createdAt: { gt: new Date(Date.now() - hours * HOUR) } }, orderBy: { createdAt: "desc" }, take: 300, include: postInclude(me.id) });
    const score = (p: PostRow) => p._count.likes + 2 * p._count.comments;
    const best = rows.filter((p) => score(p) > 0).sort((a, b) => score(b) - score(a)).slice(0, most);
    const tags = new Map<string, number>();
    for (const p of rows) for (const t of p.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
    if (best.length >= 3 || hours > 24) return { posts: best.map((p) => toPost(p, me.id)), tags: [...tags].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([tag, posts]) => ({ tag, posts })), hours };
  }
  throw new Error("unreachable");
}

/** People you do not follow yet: from your own team first, then whoever posted last. */
async function suggested(me: Me, most = 10) {
  const own = me.characterId ? await db.factionMember.findMany({ where: { characterId: me.characterId }, select: { factionId: true } }) : [];
  const teams = own.map((m) => m.factionId);
  const rows = await db.phoneAccount.findMany({
    where: { ...reachable(me), characterId: { not: null }, followers: { none: { followerId: me.id } }, NOT: { character: { userId: me.userId } } },
    take: 200,
    orderBy: { createdAt: "desc" },
    select: { ...faceSelect, bio: true, character: { select: { portraitUrl: true, memberships: { orderBy: byPlace, select: { factionId: true, faction: { select: { name: true } } } } } }, posts: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
  });
  return rows
    .map((r) => ({ r, shared: r.character!.memberships.find((m) => teams.includes(m.factionId)), last: r.posts[0]?.createdAt.getTime() ?? 0 }))
    .sort((a, b) => Number(Boolean(b.shared)) - Number(Boolean(a.shared)) || b.last - a.last)
    .slice(0, most)
    .map(({ r, shared }) => ({ face: toFace(r), why: shared ? `Also in ${shared.faction.name}` : (r.character!.memberships[0]?.faction.name ?? "New on Pulse") }));
}

export async function explore(me: Me) {
  const [{ posts, tags, hours }, people] = await Promise.all([popular(me), suggested(me)]);
  return { posts, tags, people, today: hours === 24 };
}
export async function search(me: Me, q: string) {
  const text = q.trim().slice(0, 80);
  const tag = text.replace(/^#/, "").toLowerCase();
  const [people, posts, tagged] = await Promise.all([
    text.startsWith("#") ? [] : db.phoneAccount.findMany({ where: { closedAt: null, AND: [notBlocked(me.userId)], OR: [{ handle: words(text.replace(/^@/, "")) }, { displayName: words(text.replace(/^@/, "")) }, { character: { name: words(text.replace(/^@/, "")) } }] }, orderBy: { displayName: "asc" }, take: 8, select: faceSelect }),
    listPosts(me, text.startsWith("#") ? { tags: { has: tag } } : { content: words(text) }, null, 20),
    db.$queryRaw<{ tag: string; posts: number }[]>`SELECT t AS tag, count(*)::int AS posts FROM pulse_posts, unnest(tags) AS t WHERE "moderationStatus" = 'APPROVED' AND visibility = 'PUBLIC' AND t LIKE ${`${tag.replace(/[\\%_]/g, "\\$&")}%`} GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
  ]);
  return { people: people.map((p) => ({ face: toFace(p) })), posts: posts.posts, tags: tagged };
}

/** Every picture one of your characters has posted, the newest first. */
export async function photos(me: Me, before: string | null) {
  const rows = await db.pulseImage.findMany({ where: { accountId: me.id, postId: { not: null } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 31, ...(before && { cursor: { id: before }, skip: 1 }), select: { ...pictureSelect, postId: true, post: { select: { content: true, createdAt: true } } } });
  return { photos: rows.slice(0, 30).map(({ post, postId, ...p }) => ({ ...toPicture(p), postId: postId!, text: post!.content, at: post!.createdAt.toISOString() })), more: rows.length > 30 };
}

/** For Discord and the front page, where nobody is signed in to a phone. */
const NOBODY = "00000000-0000-0000-0000-000000000000";
export const latestPosts = async (take: number) => (await db.pulsePost.findMany({ where: PUBLIC_POSTS, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take, include: postInclude(NOBODY) })).map((p) => toPost(p, NOBODY));
/** Somebody's profile for a reader without a phone. A player that blocked them, or whom they blocked, is not there. */
export async function publicProfile(viewerId: string | null, text: string) {
  const me = { userId: viewerId ?? NOBODY };
  // "Superman" is more often a name than a handle.
  const norm = normalizeHandle(text);
  const named = await db.phoneAccount.findMany({ where: { closedAt: null, OR: [...(norm ? [{ handleNorm: norm }] : []), { displayName: { equals: text.trim(), mode: "insensitive" } }] }, take: 5, select: { handle: true, handleNorm: true } });
  const found = await findAccount(me, (named.find((n) => n.handleNorm === norm) ?? named[0])?.handle ?? text);
  if (found.blockedMe || found.iBlocked) throw new ApiError(404, `@${found.handle} is not available to you.`);
  const row = await db.phoneAccount.findUniqueOrThrow({
    where: { id: found.id },
    select: {
      bio: true, isPrivate: true,
      character: { select: { id: true, memberships: { orderBy: byPlace, take: 1, select: { faction: { select: { name: true, color: true } } } } } },
      _count: { select: { followers: true, posts: { where: { moderationStatus: "APPROVED" } } } },
    },
  });
  return { face: toFace(found), bio: row.bio ?? "", closed: row.isPrivate, character: row.character && { id: row.character.id }, team: row.character?.memberships[0]?.faction ?? null, counts: { posts: row._count.posts, followers: row._count.followers } };
}
export async function handleChoices(viewerId: string | null, q: string) {
  const text = words(q.trim().replace(/^@/, ""));
  return db.phoneAccount
    .findMany({ where: { closedAt: null, AND: [notBlocked(viewerId ?? NOBODY)], ...(q.trim() && { OR: [{ handle: text }, { displayName: text }] }) }, orderBy: [{ followers: { _count: "desc" } }, { displayName: "asc" }], take: 25, select: { handle: true, displayName: true } })
    .then((rows) => rows.map((r) => ({ handle: r.handle, name: r.displayName })));
}
