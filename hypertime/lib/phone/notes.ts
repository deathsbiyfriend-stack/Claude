import { ApiError } from "../api";
import { db } from "../db";
import { notify } from "../notify";
import type { Me } from "./accounts";
import { looking, push } from "./push";
import { readPhoneSettings } from "./state";
import { faceSelect, toFace, type NoteType, type NoteView } from "./view";
import type { Prisma } from "../../generated/prisma/client";

/** The bell on the phone. Somebody can switch it off for likes, comments and so on, but not for what a moderator decided. */
type Payload = { postId?: string; commentId?: string; statusId?: string; threadId?: string; handle?: string; text?: string; story?: boolean };
type Note = { type: NoteType; actorId?: string | null; aboutId?: string | null; payload?: Payload };

const include = { actor: { select: faceSelect } } satisfies Prisma.PhoneNotificationInclude;
const toNote = (n: Prisma.PhoneNotificationGetPayload<{ include: typeof include }>): NoteView => {
  const p = n.payload as Payload;
  const href = p.threadId ? `/phone/messages/${p.threadId}` : p.postId ? `/phone/pulse/${p.postId}` : n.type === "FOLLOW" && n.actor ? `/phone/pulse/${n.actor.handle}` : "/phone/pulse";
  return { id: n.id, type: n.type as NoteType, actor: n.actor && toFace(n.actor), text: p.text ?? null, story: p.story === true, href, at: n.createdAt.toISOString(), read: n.readAt !== null };
};

export async function note(accountId: string, { type, actorId = null, aboutId = null, payload = {} }: Note) {
  if (accountId === actorId) return;
  const account = await db.phoneAccount.findUnique({ where: { id: accountId }, select: { settings: true, closedAt: true } });
  if (!account || account.closedAt) return;
  if (!readPhoneSettings(account.settings).notifications && !type.startsWith("POST_")) return;
  // Liking, taking it back and liking again is still one like.
  const again = actorId && ["LIKE", "FOLLOW", "STATUS_LIKE"].includes(type) ? await db.phoneNotification.findFirst({ where: { accountId, type, actorId, aboutId }, select: { id: true } }) : null;
  if (again) return;
  const row = await db.phoneNotification.create({ data: { accountId, type, actorId, aboutId, payload }, include });
  await push([accountId], { type: "note", note: toNote(row) });
}
/** Takes back what somebody was told, as long as they have not seen it. */
export const unnote = (accountId: string, type: NoteType, actorId: string, aboutId: string | null) => db.phoneNotification.deleteMany({ where: { accountId, type, actorId, aboutId, readAt: null } });

/**
 * A message came in. The first one since somebody last looked rings the bell on the forum, and reaches Discord through
 * Skeets. The ones after it only move that same note up, so ten messages in a row are one interruption.
 */
export async function noteMessage(to: { accountId: string; muted: boolean }[], from: { id: string; name: string; userId: string | null }, threadId: string, title: string, /** It answers a story. */ story = false) {
  for (const { accountId, muted } of to) {
    if (muted || accountId === from.id) continue;
    const account = await db.phoneAccount.findUnique({ where: { id: accountId }, select: { displayName: true, settings: true, closedAt: true, character: { select: { userId: true } } } });
    if (!account || account.closedAt) continue;
    const { count } = await db.phoneNotification.updateMany({ where: { accountId, type: "DM", aboutId: threadId, readAt: null }, data: { actorId: from.id, createdAt: new Date(), payload: { threadId, text: title, story } } });
    if (count > 0) continue;
    await db.phoneNotification.create({ data: { accountId, type: "DM", actorId: from.id, aboutId: threadId, payload: { threadId, text: title, story } } });
    const userId = account.character?.userId;
    if (userId && userId !== from.userId && readPhoneSettings(account.settings).forum && !looking(userId))
      await notify(userId, { type: "PHONE", title: `${account.displayName} has a new message`, body: `From ${from.name}. Only the first one rings here, until you have read it.`, href: `/phone/messages/${threadId}?as=${accountId}` });
  }
}

const PAGE = 30;
export async function listNotes(me: Me, before: string | null) {
  const rows = await db.phoneNotification.findMany({ where: { accountId: me.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE + 1, ...(before && { cursor: { id: before }, skip: 1 }), include });
  return { notes: rows.slice(0, PAGE).map(toNote), more: rows.length > PAGE };
}
export async function readNote(me: Me, id: string) {
  const { count } = await db.phoneNotification.updateMany({ where: { id, accountId: me.id }, data: { readAt: new Date() } });
  if (count === 0) throw new ApiError(404, "That does not exist.");
}
/** Swiped off the list. It does not matter if it is gone already. */
export const dropNote = (me: Me, id: string) => db.phoneNotification.deleteMany({ where: { id, accountId: me.id } });
/** Messages keep their own count until the chat itself is opened. */
export const readAllNotes = (me: Me) => db.phoneNotification.updateMany({ where: { accountId: me.id, readAt: null, type: { not: "DM" } }, data: { readAt: new Date() } });
