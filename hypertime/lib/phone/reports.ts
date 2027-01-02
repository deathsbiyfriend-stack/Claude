import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { banUser } from "../bans";
import { db } from "../db";
import { audit } from "../moderation";
import { notify, queueChanged } from "../notify";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import { removeImage } from "../uploads";
import { youtubePage } from "../youtube";
import type { Me } from "./accounts";
import { messageInclude, mine, toMessage } from "./chats";
import { dropImages, fileSelect } from "./images";
import { seenBy } from "./pulse";
import { push } from "./push";
import { viewStatus } from "./statuses";
import { groupName, LIMITS } from "./words";

/**
 * Reports. A moderator never opens a chat: they see the copy that was made at the moment somebody reported it, and
 * nothing that happens afterwards changes that copy. Deleting a message is no way to hide it from one.
 */
export const REPORTS = ["DM_REPORT", "GROUP_REPORT", "WALLPAPER_REPORT", "PULSE_REPORT"] as const;
export type ReportKind = (typeof REPORTS)[number];

type Who = { handle: string; name: string; userId: string | null; player: string | null };
export type SavedMessage = { id: string; by: Who; system: boolean; text: string; image: string | null; at: string; editedAt: string | null; editCount: number; isDeleted: boolean; edits: { text: string; until: string }[] };
export type Snapshot =
  | { what: "message"; chat: { kind: string; name: string; people: Who[] }; message: SavedMessage }
  | { what: "group"; chat: { kind: string; name: string; people: Who[]; picture: string | null }; messages: SavedMessage[] }
  | { what: "wallpaper"; by: Who; image: string }
  | { what: "post" | "comment" | "status"; by: Who; text: string; images: string[]; options: string[]; href: string };

const whoSelect = { handle: true, displayName: true, character: { select: { user: { select: { id: true, username: true } } } } } satisfies Prisma.PhoneAccountSelect;
const toWho = (a: Prisma.PhoneAccountGetPayload<{ select: typeof whoSelect }>): Who => ({ handle: a.handle, name: a.displayName, userId: a.character?.user.id ?? null, player: a.character?.user.username ?? null });
const savedInclude = { sender: { select: whoSelect }, image: { select: { file: true } }, edits: { orderBy: { editedAt: "desc" } } } satisfies Prisma.PhoneMessageInclude;
const save = (m: Prisma.PhoneMessageGetPayload<{ include: typeof savedInclude }>): SavedMessage => ({
  id: m.id, by: toWho(m.sender), system: m.type === "SYSTEM", text: m.content, image: m.image?.file ?? null, at: m.createdAt.toISOString(), editedAt: m.editedAt?.toISOString() ?? null, editCount: m.editCount, isDeleted: m.deletedAt !== null,
  edits: m.edits.map((e) => ({ text: e.previousContent, until: e.editedAt.toISOString() })),
});

/** The pictures in something, and its video: the clip, or where it is on YouTube. */
export const shownSelect = { ...fileSelect, youtube: true } as const;
export const shownIn = (images: { file: string; clip: string | null; youtube: string | null }[]) => images.flatMap((i) => [i.file, ...(i.clip ? [i.clip] : []), ...(i.youtube ? [youtubePage({ id: i.youtube.split(":")[0], start: Number(i.youtube.split(":")[1] ?? 0) })] : [])]);

export const phoneReportSchema = z.object({ reason: z.string().trim().min(5, "Say in a few words what is wrong.").max(LIMITS.reason, `At most ${LIMITS.reason.toLocaleString("en-US")} characters.`) });

async function file(me: Me, r: { kind: ReportKind; aboutId: string; reportedUserId: string | null; reason: string; snapshot: Snapshot }) {
  if (r.reportedUserId === me.userId) throw new ApiError(422, "That is your own.");
  if (await db.phoneReport.count({ where: { kind: r.kind, aboutId: r.aboutId, reporterId: me.userId, closedAt: null } })) throw new ApiError(409, "You have reported this already. A moderator will look at it.");
  if (!takeToken(`report:${me.userId}`, 5, 60 * 60_000)) throw new ApiError(429, "That is a lot of reports in one hour. Message a moderator instead.");
  const { id } = await db.phoneReport.create({ data: { ...r, snapshot: r.snapshot as unknown as Prisma.InputJsonObject, reporterId: me.userId } });
  // Whoever was reported hears nothing about it.
  const staff = await db.user.findMany({ where: { role: { in: ["MODERATOR", "ADMIN"] }, id: { not: me.userId } }, select: { id: true } });
  for (const { id: to } of staff) await notify(to, { type: "MODERATION", title: "Reported on the phone", body: `${me.viewer.username} reported ${{ DM_REPORT: "a message", GROUP_REPORT: "a group", WALLPAPER_REPORT: "a wallpaper", PULSE_REPORT: "a post on Pulse" }[r.kind]}.`, href: "/moderation?tab=phone" });
  queueChanged();
  return { id };
}

export async function reportMessage(me: Me, id: string, reason: string) {
  const m = await db.phoneMessage.findUnique({ where: { id }, include: savedInclude });
  if (!m) throw new ApiError(404, "That message does not exist.");
  const { chat, here } = await mine(me, m.threadId);
  if (m.type === "SYSTEM") throw new ApiError(400, "Nobody wrote that, so there is nobody to report.");
  const people = await db.phoneAccount.findMany({ where: { id: { in: here.map((p) => p.accountId) } }, select: whoSelect });
  return file(me, { kind: "DM_REPORT", aboutId: id, reportedUserId: m.sender.character?.user.id ?? null, reason, snapshot: { what: "message", chat: { kind: chat.kind, name: chat.kind === "GROUP" ? groupName(chat.name, people.map((p) => p.displayName)) : "A chat between two", people: people.map(toWho) }, message: save(m) } });
}

export async function reportGroup(me: Me, threadId: string, reason: string) {
  const { chat, here } = await mine(me, threadId);
  if (chat.kind !== "GROUP") throw new ApiError(400, "Report the message itself.");
  const [people, messages, starter] = await Promise.all([
    db.phoneAccount.findMany({ where: { id: { in: here.map((p) => p.accountId) } }, select: whoSelect }),
    db.phoneMessage.findMany({ where: { threadId }, orderBy: { createdAt: "desc" }, take: 20, include: savedInclude }),
    db.phoneAccount.findUnique({ where: { id: here.find((p) => p.role === "OWNER")!.accountId }, select: whoSelect }),
  ]);
  const owner = starter?.character?.user.id ?? null;
  return file(me, { kind: "GROUP_REPORT", aboutId: threadId, reportedUserId: owner === me.userId ? null : owner, reason, snapshot: { what: "group", chat: { kind: "GROUP", name: groupName(chat.name, people.map((p) => p.displayName)), people: people.map(toWho), picture: chat.picture?.file ?? null }, messages: messages.reverse().map(save) } });
}

/** A post, a comment or a story. The copy of a story is still there once the story itself is over. */
export async function reportPulse(me: Me, what: "post" | "comment" | "status", id: string, reason: string) {
  if (what === "status") {
    await viewStatus(me, id);
    const s = await db.pulseStatus.findUniqueOrThrow({ where: { id }, include: { account: { select: whoSelect }, image: { select: shownSelect } } });
    return file(me, { kind: "PULSE_REPORT", aboutId: id, reportedUserId: s.account.character?.user.id ?? null, reason, snapshot: { what: "status", by: toWho(s.account), text: s.content, images: shownIn(s.image ? [s.image] : []), options: [], href: `/phone/pulse/${s.account.handle}` } });
  }
  if (what === "post") {
    const p = await db.pulsePost.findFirst({ where: { id, ...seenBy(me) }, include: { author: { select: whoSelect }, images: { orderBy: { place: "asc" }, select: shownSelect }, poll: { select: { options: { orderBy: { order: "asc" }, select: { label: true } } } } } });
    if (!p) throw new ApiError(404, "That post is not on Pulse any more.");
    return file(me, { kind: "PULSE_REPORT", aboutId: id, reportedUserId: p.author.character?.user.id ?? null, reason, snapshot: { what: "post", by: toWho(p.author), text: p.content, images: shownIn(p.images), options: p.poll?.options.map((o) => o.label) ?? [], href: `/phone/pulse/${id}` } });
  }
  const c = await db.pulseComment.findFirst({ where: { id, moderationStatus: "APPROVED", deletedAt: null, post: seenBy(me) }, include: { author: { select: whoSelect }, image: { select: { file: true } } } });
  if (!c) throw new ApiError(404, "That comment is gone.");
  return file(me, { kind: "PULSE_REPORT", aboutId: id, reportedUserId: c.author.character?.user.id ?? null, reason, snapshot: { what: "comment", by: toWho(c.author), text: c.content, images: c.image ? [c.image.file] : [], options: [], href: `/phone/pulse/${c.postId}` } });
}

export async function reportWallpaper(me: Me, accountId: string, reason: string) {
  const a = await db.phoneAccount.findUnique({ where: { id: accountId }, select: { ...whoSelect, wallpaper: { select: { file: true } } } });
  if (!a?.wallpaper) throw new ApiError(404, "They have no wallpaper of their own.");
  return file(me, { kind: "WALLPAPER_REPORT", aboutId: accountId, reportedUserId: a.character?.user.id ?? null, reason, snapshot: { what: "wallpaper", by: toWho(a), image: a.wallpaper.file } });
}

// ---- What a moderator does about it

export const closeSchema = z
  .object({ action: z.enum(["WARN", "BAN", "REMOVE", "DISMISS"]), comment: z.string().trim().max(1000).default(""), days: z.number().int().min(1).max(3650).nullable().default(7), /** In a group: which of them. */ userId: z.uuid().nullish() })
  .refine((c) => c.action === "DISMISS" || c.comment.length >= 5, { message: "Write a few words to the player.", path: ["comment"] });

const filesIn = (s: Snapshot) => (s.what === "message" ? [s.message.image] : s.what === "group" ? [s.chat.picture, ...s.messages.map((m) => m.image)] : s.what === "wallpaper" ? [s.image] : s.images).filter((f) => f !== null);

export async function closeReport(viewer: Viewer, id: string, input: z.output<typeof closeSchema>) {
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can do that.");
  const report = await db.phoneReport.findUnique({ where: { id } });
  if (!report) throw new ApiError(404, "That report does not exist.");
  const snapshot = report.snapshot as unknown as Snapshot;
  const known = snapshot.what === "group" ? [...snapshot.chat.people, ...snapshot.messages.map((m) => m.by)].flatMap((p) => p.userId ?? []) : [report.reportedUserId];
  const target = input.userId && known.includes(input.userId) ? input.userId : report.reportedUserId;
  if (report.reportedUserId === viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Ask another moderator. This one is about you.");
  if ((input.action === "WARN" || input.action === "BAN") && !target) throw new ApiError(422, "Choose who this is for.");
  // Taken first: of two moderators at once, only one gets to act on it.
  const { count } = await db.phoneReport.updateMany({ where: { id, closedAt: null }, data: { closedAt: new Date(), closedById: viewer.id, outcome: input.action } });
  if (count === 0) throw new ApiError(409, "Another moderator has handled this one.");
  try {
    if (input.action === "BAN") await banUser(viewer, { userId: target!, days: input.days, reason: input.comment });
    if (input.action === "WARN") await notify(target!, { type: "MODERATION", title: "A warning from the moderators", body: input.comment, href: "/rules" });
    if (input.action === "REMOVE") await remove(viewer, report.kind as ReportKind, report.aboutId, snapshot, input.comment, target);
  } catch (e) {
    await db.phoneReport.update({ where: { id }, data: { closedAt: null, closedById: null, outcome: null } });
    throw e;
  }
  // The same thing, reported by somebody else, is settled with it.
  await db.phoneReport.updateMany({ where: { kind: report.kind, aboutId: report.aboutId, closedAt: null }, data: { closedAt: new Date(), closedById: viewer.id, outcome: input.action } });
  await audit(viewer.id, { targetType: "PHONE_REPORT", targetId: id, action: `${report.kind}_${input.action}`, comment: input.comment || null });
  await clearEvidence(snapshot);
  queueChanged();
  return { outcome: input.action };
}

async function remove(viewer: Viewer, kind: ReportKind, aboutId: string, snapshot: Snapshot, comment: string, target: string | null) {
  if (kind === "WALLPAPER_REPORT") {
    const account = await db.phoneAccount.findUnique({ where: { id: aboutId }, select: { wallpaperImageId: true } });
    if (account?.wallpaperImageId) await dropImages([account.wallpaperImageId]);
    if (target) await notify(target, { type: "MODERATION", title: "Your wallpaper was taken down", body: comment, href: "/phone/settings" });
  } else if (kind === "PULSE_REPORT") {
    const { reviewPulse } = await import("./desk");
    await reviewPulse(viewer, { what: snapshot.what as "post" | "comment" | "status", id: aboutId, action: "DENY", comment }, true);
  } else if (kind === "DM_REPORT") {
    const { count } = await db.phoneMessage.updateMany({ where: { id: aboutId, deletedAt: null }, data: { deletedAt: new Date() } });
    const m = await db.phoneMessage.findUnique({ where: { id: aboutId }, include: { ...messageInclude, thread: { select: { participants: { where: { leftAt: null }, select: { accountId: true } } } } } });
    if (m && count > 0) await push(m.thread.participants.map((p) => p.accountId), { type: "dm:delete", threadId: m.threadId, message: toMessage(m) });
    if (target) await notify(target, { type: "MODERATION", title: "A message of yours was taken down", body: comment, href: "/phone/messages" });
  } else throw new ApiError(422, "Report the messages that are the trouble, or speak to the players.");
}

/** A picture that was kept only because of this report can go now. */
async function clearEvidence(snapshot: Snapshot) {
  const files = filesIn(snapshot);
  if (files.length === 0) return;
  const [used, open] = await Promise.all([db.pulseImage.findMany({ where: { OR: [{ file: { in: files } }, { clip: { in: files } }] }, select: fileSelect }), db.phoneReport.findMany({ where: { closedAt: null }, select: { snapshot: true } })]);
  const kept = JSON.stringify(open);
  await Promise.all(files.filter((f) => !used.some((u) => u.file === f || u.clip === f) && !kept.includes(f)).map(removeImage));
}
