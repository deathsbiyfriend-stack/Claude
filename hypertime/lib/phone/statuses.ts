import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { db } from "../db";
import { queueChanged } from "../notify";
import { takeToken } from "../rate-limit";
import type { Me } from "./accounts";
import { openChat, sendMessage } from "./chats";
import { dropFiles, fileSelect, filesOf, usePhotos } from "./images";
import { note, unnote } from "./notes";
import { friendOf, notBlocked, startsAs, type statusSchema } from "./pulse";
import { faceSelect, pictureSelect, toFace, toPicture, type StatusReel, type StatusView } from "./view";
import { cut, LIMITS } from "./words";

const DAY = 24 * 60 * 60_000;
/** How long the row stays after a story has gone from the phone. Its clip takes up far more room than a picture, and goes the day after. */
export const KEEP_DAYS = 30;

const include = (me: Pick<Me, "id">) =>
  ({ account: { select: faceSelect }, image: { select: pictureSelect }, views: { orderBy: { createdAt: "desc" }, take: 100, select: { accountId: true, liked: true, account: { select: faceSelect } }, where: { OR: [{ accountId: me.id }, { status: { accountId: me.id } }] } } }) satisfies Prisma.PulseStatusInclude;
type Row = Prisma.PulseStatusGetPayload<{ include: ReturnType<typeof include> }>;
const toStatus = (s: Row, me: Pick<Me, "id">): StatusView => {
  const mine = s.accountId === me.id;
  const own = s.views.find((v) => v.accountId === me.id);
  return {
    id: s.id, text: s.content, ground: s.ground, font: s.font, image: s.image && toPicture(s.image), at: s.createdAt.toISOString(), until: s.expiresAt.toISOString(), friends: s.visibility === "FRIENDS",
    status: s.moderationStatus, comment: mine ? s.modComment : null,
    seen: mine || Boolean(own), liked: own?.liked ?? false,
    seenBy: mine ? s.views.filter((v) => v.accountId !== me.id).map((v) => ({ face: toFace(v.account), liked: v.liked })) : null,
  };
};

/** Up for a day, and then gone by itself. */
const running = () => ({ expiresAt: { gt: new Date() } }) satisfies Prisma.PulseStatusWhereInput;
const visibleTo = (me: Pick<Me, "id" | "userId">): Prisma.PulseStatusWhereInput => ({ OR: [{ accountId: me.id }, { moderationStatus: "APPROVED", account: notBlocked(me.userId), OR: [{ visibility: "PUBLIC", account: { isPrivate: false } }, { account: friendOf(me.id) }] }] });

export async function addStatus(me: Me, input: z.output<typeof statusSchema>) {
  if (!takeToken(`phone-status:${me.userId}`, 20, DAY)) throw new ApiError(429, "That is a lot of stories for one day.");
  const status = await startsAs(me.viewer);
  const row = await db.$transaction(async (tx) => {
    const s = await tx.pulseStatus.create({ data: { accountId: me.id, content: input.content, ground: input.ground, font: input.font, visibility: input.visibility, moderationStatus: status, expiresAt: new Date(Date.now() + DAY) } });
    if (input.image) await usePhotos(tx, me, [input.image], { statusId: s.id });
    return tx.pulseStatus.findUniqueOrThrow({ where: { id: s.id }, include: include(me) });
  });
  if (status !== "APPROVED") queueChanged();
  return toStatus(row, me);
}

const reels = (rows: Row[], me: Me): StatusReel[] => {
  const by = new Map<string, StatusReel>();
  for (const s of rows) {
    const reel = by.get(s.accountId) ?? { face: toFace(s.account), mine: s.accountId === me.id, statuses: [] };
    reel.statuses.push(toStatus(s, me));
    by.set(s.accountId, reel);
  }
  // Your own first, then whatever you have not seen.
  return [...by.values()].sort((a, b) => Number(b.mine) - Number(a.mine) || Number(a.statuses.every((s) => s.seen)) - Number(b.statuses.every((s) => s.seen)));
};
/** The row of faces at the top of Pulse: yours, and everybody you follow. */
export async function statusStrip(me: Me) {
  return reels(await db.pulseStatus.findMany({ where: { AND: [running(), visibleTo(me), { OR: [{ accountId: me.id }, { account: { followers: { some: { followerId: me.id } } } }] }] }, orderBy: { createdAt: "asc" }, take: 200, include: include(me) }), me);
}
/** What one person has up right now, from their profile. */
export async function statusesOf(me: Me, accountId: string) {
  return reels(await db.pulseStatus.findMany({ where: { AND: [running(), visibleTo(me), { accountId }] }, orderBy: { createdAt: "asc" }, include: include(me) }), me);
}

const find = async (me: Me, id: string) => {
  const s = await db.pulseStatus.findFirst({ where: { id, AND: [running(), visibleTo(me)] }, include: include(me) });
  if (!s) throw new ApiError(404, "That story is gone.");
  return s;
};
/** Looking at one counts, once for each account. */
export async function viewStatus(me: Me, id: string) {
  const s = await find(me, id);
  if (s.accountId !== me.id) await db.pulseStatusView.createMany({ data: [{ statusId: id, accountId: me.id }], skipDuplicates: true });
  return { ...toStatus(s, me), seen: true };
}
export async function likeStatus(me: Me, id: string, on: boolean) {
  const s = await find(me, id);
  if (s.accountId === me.id || s.moderationStatus !== "APPROVED") throw new ApiError(422, "You cannot like that one.");
  await db.pulseStatusView.upsert({ where: { statusId_accountId: { statusId: id, accountId: me.id } }, create: { statusId: id, accountId: me.id, liked: on }, update: { liked: on } });
  if (on) await note(s.accountId, { type: "STATUS_LIKE", actorId: me.id, aboutId: id, payload: { statusId: id, text: cut(s.content, 80) } });
  else await unnote(s.accountId, "STATUS_LIKE", me.id, id);
  return { liked: on };
}
export const answerSchema = z.object({ content: z.string().trim().min(1, "Write something first.").max(LIMITS.post, `An answer can be at most ${LIMITS.post} characters.`) });
/** Answering a story is a message, in the chat you already have with them or in a new one. Only the two of you can read it. */
export async function answerStatus(me: Me, id: string, { content }: z.output<typeof answerSchema>) {
  const s = await find(me, id);
  if (s.accountId === me.id || s.moderationStatus !== "APPROVED") throw new ApiError(422, "You cannot answer that one.");
  const chat = await openChat(me, s.account.handle);
  return { threadId: chat.id, message: await sendMessage(me, chat.id, { content }, id) };
}
export async function deleteStatus(me: Me, id: string) {
  const s = await db.pulseStatus.findFirst({ where: { id, accountId: me.id }, select: { image: { select: fileSelect } } });
  if (!s) throw new ApiError(404, "That story is gone.");
  await db.pulseStatus.delete({ where: { id } });
  if (s.image) await dropFiles(filesOf([s.image]));
}
/** The phone stops showing a status after a day. A month later there is nobody left who could ask about it. */
export async function sweepStatuses(now = new Date()) {
  const over = (days: number) => ({ expiresAt: { lt: new Date(now.getTime() - days * DAY) } });
  const films = await db.pulseImage.findMany({ where: { clip: { not: null }, status: over(1) }, select: { id: true, clip: true } });
  await db.pulseImage.updateMany({ where: { id: { in: films.map((f) => f.id) } }, data: { clip: null } });
  const old = over(KEEP_DAYS);
  const files = await db.pulseImage.findMany({ where: { status: old }, select: fileSelect });
  await db.pulseStatus.deleteMany({ where: old });
  await dropFiles([...films.map((f) => f.clip!), ...filesOf(files)]);
}
