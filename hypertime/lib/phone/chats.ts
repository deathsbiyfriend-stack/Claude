import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import type { Me } from "./accounts";
import { usePhotos } from "./images";
import { note, noteMessage } from "./notes";
import { findAccount } from "./pulse";
import { push } from "./push";
import { faceSelect, pictureSelect, toFace, toPicture, type ChatLine, type ChatView, type Member, type MessageView } from "./view";
import { cut, groupName, LIMITS, mentionsIn, REACTIONS } from "./words";

/**
 * Messages between characters. Nobody but the people in a chat can read it, and no moderator can open one: what
 * they see is the copy that came with a report. Everything in here starts from `mine`, which only finds a chat you are in.
 */
const PAGE = 40;

export const messageInclude = { image: { select: pictureSelect }, status: { select: { id: true, content: true, ground: true, font: true, expiresAt: true, moderationStatus: true, image: { select: pictureSelect } } }, reactions: { orderBy: { createdAt: "asc" }, select: { emoji: true, accountId: true } } } satisfies Prisma.PhoneMessageInclude;
export type MessageRow = Prisma.PhoneMessageGetPayload<{ include: typeof messageInclude }>;
export function toMessage(m: MessageRow): MessageView {
  const deleted = m.deletedAt !== null;
  const s = m.status;
  const reactions = new Map<string, string[]>();
  if (!deleted) for (const r of m.reactions) reactions.set(r.emoji, [...(reactions.get(r.emoji) ?? []), r.accountId]);
  return {
    id: m.id, threadId: m.threadId, senderId: m.senderId, system: m.type === "SYSTEM", at: m.createdAt.toISOString(), edits: deleted ? 0 : m.editCount, deleted,
    // What was deleted stays in the database for a report. It does not go out again, not even hidden in the page.
    text: deleted ? "" : m.content,
    image: deleted || !m.image ? null : toPicture(m.image),
    story: deleted || !m.toStory ? null : { now: s && s.expiresAt > new Date() && s.moderationStatus === "APPROVED" ? { id: s.id, text: s.content, ground: s.ground, font: s.font, image: s.image && toPicture(s.image) } : null },
    reactions: [...reactions].map(([emoji, by]) => ({ emoji, by })),
  };
}

const chatInclude = { picture: { select: pictureSelect }, participants: { orderBy: [{ joinedAt: "asc" }, { id: "asc" }], include: { account: { select: { ...faceSelect, character: { select: { portraitUrl: true, userId: true } } } } } } } satisfies Prisma.PhoneDMThreadInclude;
export type Chat = Prisma.PhoneDMThreadGetPayload<{ include: typeof chatInclude }>;
export type Seat = Chat["participants"][number];

const notIn = () => new ApiError(403, "You are not in this chat.");
/** The chat, if this phone is in it right now. Somebody who left or was removed is treated like anybody else. */
export async function mine(me: Pick<Me, "id">, threadId: string): Promise<{ chat: Chat; seat: Seat; here: Seat[] }> {
  const chat = await db.phoneDMThread.findUnique({ where: { id: threadId }, include: chatInclude });
  if (!chat) throw new ApiError(404, "That chat does not exist.");
  const here = chat.participants.filter((p) => p.leftAt === null);
  if (chat.archivedAt) throw new ApiError(410, "Everybody has left this group.");
  const seat = here.find((p) => p.accountId === me.id);
  if (!seat) throw notIn();
  return { chat, seat, here };
}

/** Why nothing can be sent in a direct chat, or null when it can. */
async function silence(me: Pick<Me, "id" | "userId">, chat: Chat): Promise<string | null> {
  if (chat.kind === "GROUP") return null;
  const them = chat.participants.find((p) => p.accountId !== me.id)?.account;
  if (!them || them.closedAt) return `${them?.displayName ?? "This character"} has left the story, so this number is not in service.`;
  if (!them.character) return null;
  const blocks = await db.phoneBlock.findMany({ where: { OR: [{ userId: me.userId, blockedId: them.character.userId }, { userId: them.character.userId, blockedId: me.userId }] } });
  if (blocks.some((b) => b.userId === me.userId)) return `You blocked ${them.displayName}. Unblock them on their profile to write to them.`;
  return blocks.length > 0 ? `${them.displayName} is not taking messages from you.` : null;
}

const toMember = (p: Seat): Member => ({ ...toFace(p.account), role: p.role === "OWNER" ? "OWNER" : "MEMBER", readAt: p.lastReadAt?.toISOString() ?? null });

export async function readChat(me: Me, threadId: string): Promise<ChatView> {
  const { chat, seat, here } = await mine(me, threadId);
  return {
    id: chat.id, kind: chat.kind, name: chat.name, picture: chat.picture && toPicture(chat.picture),
    members: here.map(toMember),
    gone: chat.participants.filter((p) => p.leftAt !== null).map((p) => toFace(p.account)),
    owner: here.find((p) => p.role === "OWNER")?.accountId ?? null,
    muted: seat.muted,
    silent: await silence(me, chat),
  };
}

export async function listChats(me: Me, q = ""): Promise<ChatLine[]> {
  const text = q.trim().replace(/^@/, "");
  const like = { contains: text.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
  const seats = await db.phoneDMThreadParticipant.findMany({
    where: {
      accountId: me.id, leftAt: null,
      thread: { archivedAt: null, ...(text && { OR: [{ name: like }, { participants: { some: { accountId: { not: me.id }, leftAt: null, account: { OR: [{ handle: like }, { displayName: like }] } } } }, { messages: { some: { type: "TEXT", deletedAt: null, content: like } } }] }) },
    },
    orderBy: { thread: { lastMessageAt: "desc" } },
    take: 100,
    select: { muted: true, clearedAt: true, thread: { include: { ...chatInclude, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { content: true, type: true, senderId: true, deletedAt: true, image: { select: { id: true } }, sender: { select: { displayName: true } } } } } } },
  });
  const counts = seats.length === 0 ? [] : await db.$queryRaw<{ id: string; n: number }[]>`
    SELECT p."threadId"::text AS id, count(*)::int AS n FROM phone_dm_participants p JOIN phone_messages m ON m."threadId" = p."threadId"
    WHERE p."accountId" = ${me.id}::uuid AND p."leftAt" IS NULL AND m.type = 'TEXT' AND m."deletedAt" IS NULL AND m."senderId" <> p."accountId" AND m."createdAt" > coalesce(p."lastReadAt", p."joinedAt") GROUP BY 1`;
  const unread = new Map(counts.map((c) => [c.id, c.n]));
  return seats.map(({ muted, clearedAt, thread: t }) => {
    const here = t.participants.filter((p) => p.leftAt === null);
    const others = (t.kind === "GROUP" ? here : t.participants).filter((p) => p.accountId !== me.id).map((p) => toFace(p.account));
    const [last] = t.messages;
    const own = last?.senderId === me.id;
    const said = !last ? null : last.deletedAt ? "Message deleted" : last.type === "SYSTEM" ? last.content : `${own ? "You: " : t.kind === "GROUP" ? `${last.sender.displayName}: ` : ""}${cut(last.content, 90) || (last.image ? "Sent a picture" : "")}`;
    return { id: t.id, kind: t.kind, title: t.kind === "GROUP" ? groupName(t.name, others.map((f) => f.name)) : (others[0]?.name ?? "Nobody"), picture: t.picture && toPicture(t.picture), faces: others.slice(0, 3), members: here.length, muted, unread: unread.get(t.id) ?? 0, cleared: clearedAt !== null && clearedAt >= t.lastMessageAt, at: t.lastMessageAt.toISOString(), last: said === null ? null : { text: said, mine: own } };
  });
}

export async function listMessages(me: Me, threadId: string, before: string | null) {
  await mine(me, threadId);
  const rows = await db.phoneMessage.findMany({ where: { threadId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE + 1, ...(before && { cursor: { id: before }, skip: 1 }), include: messageInclude });
  return { messages: rows.slice(0, PAGE).reverse().map(toMessage), more: rows.length > PAGE };
}

/** The direct chat between two accounts. There is only ever one, however many times and from whichever side it is asked for. */
export async function openChat(me: Me, handle: string) {
  const them = await findAccount(me, handle);
  if (them.id === me.id) throw new ApiError(422, "Choose somebody else to write to.");
  const pair = [me.id, them.id].sort().join(":");
  const found = await db.phoneDMThread.findUnique({ where: { pair }, select: { id: true } });
  if (found) return { id: found.id, made: false };
  if (them.iBlocked || them.blockedMe) throw new ApiError(403, them.iBlocked ? `You blocked ${them.displayName}. Unblock them first.` : `${them.displayName} is not taking messages from you.`);
  if (!takeToken(`phone-chat:${me.userId}`, 30, 60 * 60_000)) throw new ApiError(429, "That is a lot of new chats in one hour. Give it a while.");
  await db.phoneDMThread.createMany({ data: [{ pair, createdById: me.id }], skipDuplicates: true });
  const { id } = await db.phoneDMThread.findUniqueOrThrow({ where: { pair }, select: { id: true } });
  await db.phoneDMThreadParticipant.createMany({ data: [me.id, them.id].map((accountId) => ({ threadId: id, accountId })), skipDuplicates: true });
  return { id, made: true };
}

export const messageSchema = z.object({ content: z.string().trim().max(LIMITS.message, `A message can be at most ${LIMITS.message.toLocaleString("en-US")} characters.`).default(""), image: z.object({ id: z.uuid() }).nullish() }).refine((m) => m.content || m.image, "Write something first.");

export async function sendMessage(me: Me, threadId: string, input: z.output<typeof messageSchema>, /** The story it answers. */ statusId?: string): Promise<MessageView> {
  const { chat, here } = await mine(me, threadId);
  const quiet = await silence(me, chat);
  if (quiet) throw new ApiError(403, quiet);
  if (!takeToken(`phone-message:${me.userId}`, 40, 60_000)) throw new ApiError(429, "That is a lot of messages in one minute. Give it a moment.");
  const row = await db.$transaction(async (tx) => {
    const m = await tx.phoneMessage.create({ data: { threadId, senderId: me.id, content: input.content, ...(statusId && { statusId, toStory: true }) } });
    if (input.image) await usePhotos(tx, me, [input.image], { messageId: m.id });
    await tx.phoneDMThread.update({ where: { id: threadId }, data: { lastMessageAt: m.createdAt } });
    // Whoever writes has read what was there.
    await tx.phoneDMThreadParticipant.update({ where: { threadId_accountId: { threadId, accountId: me.id } }, data: { lastReadAt: m.createdAt } });
    return tx.phoneMessage.findUniqueOrThrow({ where: { id: m.id }, include: messageInclude });
  });
  const message = toMessage(row);
  const from = toFace(here.find((p) => p.accountId === me.id)!.account);
  const said = { type: "dm:message", threadId, message, from } as const;
  await push(here.filter((p) => !p.muted).map((p) => p.accountId), said);
  await push(here.filter((p) => p.muted).map((p) => p.accountId), { ...said, quiet: true });
  const title = chat.kind === "GROUP" ? groupName(chat.name, here.map((p) => p.account.displayName)) : "";
  const named = chat.kind === "GROUP" ? mentionsIn(input.content) : [];
  const others = here.filter((p) => p.accountId !== me.id);
  await noteMessage(others.map((p) => ({ accountId: p.accountId, muted: p.muted })), { id: me.id, name: me.name, userId: me.characterId ? me.userId : null }, threadId, title, Boolean(statusId));
  // A name gets through to somebody who muted the group.
  for (const p of others) if (named.includes(p.account.handle)) await note(p.accountId, { type: "MENTION", actorId: me.id, aboutId: message.id, payload: { threadId, text: cut(input.content, 120) } });
  return message;
}

export async function markRead(me: Me, threadId: string) {
  const { here } = await mine(me, threadId);
  const at = new Date();
  await db.phoneDMThreadParticipant.update({ where: { threadId_accountId: { threadId, accountId: me.id } }, data: { lastReadAt: at } });
  await db.phoneNotification.updateMany({ where: { accountId: me.id, type: "DM", aboutId: threadId, readAt: null }, data: { readAt: at } });
  await push(here.map((p) => p.accountId), { type: "dm:read", threadId, accountId: me.id, at: at.toISOString() });
}
export async function sayTyping(me: Me, threadId: string) {
  if (!takeToken(`phone-typing:${me.id}`, 40, 60_000)) return;
  const { chat, here } = await mine(me, threadId);
  if (await silence(me, chat)) return;
  await push(here.filter((p) => p.accountId !== me.id).map((p) => p.accountId), { type: "dm:typing", threadId, from: toFace(here.find((p) => p.accountId === me.id)!.account) });
}
export async function muteChat(me: Me, threadId: string, muted: boolean) {
  await mine(me, threadId);
  await db.phoneDMThreadParticipant.update({ where: { threadId_accountId: { threadId, accountId: me.id } }, data: { muted } });
  return { muted };
}

// ---- One message

async function findMessage(me: Me, id: string) {
  const m = await db.phoneMessage.findUnique({ where: { id }, include: messageInclude });
  if (!m) throw new ApiError(404, "That message does not exist.");
  return { m, ...(await mine(me, m.threadId)) };
}
const again = async (id: string, tx: Tx | typeof db = db) => toMessage(await tx.phoneMessage.findUniqueOrThrow({ where: { id }, include: messageInclude }));

/** Only the words can change. A picture stays what it was, and so does the time it was sent. */
export async function editMessage(me: Me, id: string, content: string): Promise<MessageView> {
  const { m, here } = await findMessage(me, id);
  if (m.type === "SYSTEM") throw new ApiError(403, "Nobody wrote that, so nobody can change it.");
  if (m.senderId !== me.id) throw new ApiError(403, "You can only change your own messages.");
  if (m.deletedAt) throw new ApiError(409, "This message was deleted.");
  if (!content && !m.image) throw new ApiError(422, "Write something, or delete the message.");
  if (content === m.content) return toMessage(m);
  const message = await db.$transaction(async (tx) => {
    // Only the version we just read can change, so two edits at once cannot lose one of the older versions.
    const { count } = await tx.phoneMessage.updateMany({ where: { id, deletedAt: null, editCount: m.editCount }, data: { content, editedAt: new Date(), editCount: { increment: 1 } } });
    if (count === 0) throw new ApiError(409, "This message changed a moment ago. Try again.");
    await tx.phoneMessageEdit.create({ data: { messageId: id, previousContent: m.content } });
    return again(id, tx);
  });
  await push(here.map((p) => p.accountId), { type: "dm:edit", threadId: m.threadId, message });
  return message;
}

export async function deleteMessage(me: Me, id: string): Promise<MessageView> {
  const { m, here } = await findMessage(me, id);
  if (m.type === "SYSTEM") throw new ApiError(403, "Nobody wrote that, so nobody can delete it.");
  if (m.senderId !== me.id) throw new ApiError(403, "You can only delete your own messages.");
  await db.phoneMessage.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } });
  const message = await again(id);
  await push(here.map((p) => p.accountId), { type: "dm:delete", threadId: m.threadId, message });
  return message;
}

export const reactionSchema = z.object({ emoji: z.enum(REACTIONS).nullable() });
export async function react(me: Me, id: string, emoji: string | null): Promise<MessageView> {
  const { m, here } = await findMessage(me, id);
  if (m.type === "SYSTEM") throw new ApiError(403, "There is nothing to react to there.");
  if (m.deletedAt) throw new ApiError(409, "This message was deleted.");
  const key = { messageId_accountId: { messageId: id, accountId: me.id } };
  if (emoji) await db.phoneMessageReaction.upsert({ where: key, create: { messageId: id, accountId: me.id, emoji }, update: { emoji } });
  else await db.phoneMessageReaction.deleteMany({ where: { messageId: id, accountId: me.id } });
  const message = await again(id);
  await push(here.map((p) => p.accountId), { type: "dm:react", threadId: m.threadId, message });
  return message;
}

/** Everything a message used to say. For whoever wrote it, and for moderators only once somebody has reported it. */
export async function messageHistory(viewer: Viewer, me: Me | null, id: string) {
  const m = await db.phoneMessage.findUnique({ where: { id }, include: { edits: { orderBy: { editedAt: "desc" } } } });
  if (!m) throw new ApiError(404, "That message does not exist.");
  const own = me !== null && m.senderId === me.id;
  if (own) await mine(me, m.threadId);
  const reported = !own && isMod(viewer) && (await db.phoneReport.count({ where: { kind: "DM_REPORT", aboutId: id } })) > 0;
  if (!own && !reported) throw new ApiError(403, "Only whoever wrote it can see what it said before.");
  if (own && m.deletedAt) throw new ApiError(409, "This message was deleted.");
  return { now: { text: m.content, at: (m.editedAt ?? m.createdAt).toISOString() }, before: m.edits.map((e) => ({ text: e.previousContent, until: e.editedAt.toISOString() })) };
}
