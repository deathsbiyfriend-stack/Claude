import type { z } from "zod";
import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import { notify, queueChanged } from "../notify";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import { requireReadable } from "./access";
import { inPrint } from "./kinds";
import type { letterSchema } from "./schemas";

/** The Letters Page. Readers write, the owner of the comic answers, and only the owner decides what is printed. */
const WAITING = 3;
const lettersHref = (runId: string) => `/comics/runs/${runId}#letters`;
const inboxHref = (runId: string) => `/comics/runs/${runId}/letters`;

export async function writeLetter(viewer: Viewer, runId: string, input: z.output<typeof letterSchema>) {
  const run = await requireReadable(runId, viewer);
  if (!inPrint(run.status) || run.deletedAt) throw new ApiError(403, run.status === "HIATUS" || run.status === "CANCELLED" ? "This comic does not take letters at the moment." : "This comic is not out yet, so it has no letters page.");
  if (run.ownerId === viewer.id) throw new ApiError(403, "This is your own comic. The Soapbox is where you talk to your readers.");
  if (!takeToken(`comic-letter:${viewer.id}`, 10, 60 * 60_000)) throw new ApiError(429, "That is a lot of post for one hour. Try again later.");
  if ((await db.comicLetter.count({ where: { runId, authorId: viewer.id, status: "SUBMITTED" } })) >= WAITING) throw new ApiError(409, `You have ${WAITING} letters waiting here. Give them time to answer.`);
  if (input.issueId && !(await db.comicIssue.count({ where: { id: input.issueId, runId } }))) throw new ApiError(422, "That issue is not part of this comic.");
  const letter = await db.comicLetter.create({ data: { runId, authorId: viewer.id, ...input }, select: { id: true } });
  await notify(run.ownerId, { type: "COMIC", title: `A letter for "${run.title}"`, body: `${viewer.username} wrote to you. You can answer it and print it.`, href: inboxHref(runId) });
  return letter;
}

/** The letter, for the owner of the comic it was sent to, and for nobody else: not even an admin prints somebody else's post. */
async function requireInbox(viewer: Viewer, id: string) {
  const letter = await db.comicLetter.findUnique({ where: { id }, include: { run: { select: { title: true, ownerId: true, status: true, deletedAt: true } } } });
  if (!letter || letter.run.deletedAt) throw new ApiError(404, "That letter does not exist.");
  if (letter.run.ownerId !== viewer.id) throw new ApiError(403, "Only the owner of the comic decides about its letters.");
  return letter;
}
export async function answerLetter(viewer: Viewer, id: string, response: string | null) {
  const letter = await requireInbox(viewer, id);
  await db.comicLetter.update({ where: { id }, data: { response, respondedById: response ? viewer.id : null } });
  if (response && !letter.response) await notify(letter.authorId, { type: "COMIC", title: `"${letter.run.title}" answered your letter`, body: response.slice(0, 200), href: letter.status === "PUBLISHED" ? lettersHref(letter.runId) : "/me/letters" });
  return { id, response };
}
export async function publishLetter(viewer: Viewer, id: string, response?: string | null) {
  const letter = await requireInbox(viewer, id);
  if (!inPrint(letter.run.status)) throw new ApiError(403, "This comic does not print letters at the moment.");
  if (letter.reportedAt) throw new ApiError(409, "A moderator is looking at this letter first.");
  const { count } = await db.comicLetter.updateMany({ where: { id, status: { not: "PUBLISHED" } }, data: { status: "PUBLISHED", publishedAt: new Date(), ...(response !== undefined && { response, respondedById: response ? viewer.id : null }) } });
  if (count === 0) throw new ApiError(409, "This letter is printed already.");
  await notify(letter.authorId, { type: "COMIC", title: `Your letter is in "${letter.run.title}"`, body: response || letter.response ? "They printed it, with an answer." : "They printed it on the letters page.", href: lettersHref(letter.runId) });
  return { id, status: "PUBLISHED" as const };
}
export async function declineLetter(viewer: Viewer, id: string) {
  await requireInbox(viewer, id);
  await db.comicLetter.update({ where: { id }, data: { status: "DECLINED", publishedAt: null } });
  return { id, status: "DECLINED" as const };
}
/** Whoever wrote it can take it back. A moderator can take it away. */
export async function removeLetter(viewer: Viewer, id: string, reason?: string | null) {
  const letter = await db.comicLetter.findUnique({ where: { id }, select: { authorId: true, reportedById: true, run: { select: { title: true } }, author: { select: { username: true, role: true } } } });
  if (!letter) throw new ApiError(404, "That letter is already gone.");
  const mine = letter.authorId === viewer.id;
  if (!mine && !isMod(viewer)) throw new ApiError(403, "Only the person who wrote it can take it back.");
  if (!mine && letter.author.role === "ADMIN" && viewer.role !== "ADMIN") throw new ApiError(403, "Only an admin can remove an admin’s letter.");
  await db.comicLetter.delete({ where: { id } });
  if (!mine) {
    await audit(viewer.id, { targetType: "COMIC_LETTER", targetId: id, action: "COMIC_LETTER_REMOVE", comment: `By ${letter.author.username}, to "${letter.run.title}".${reason ? ` ${reason}` : ""}` });
    await notify(letter.authorId, { type: "MODERATION", title: `Your letter to "${letter.run.title}" was removed`, body: reason ?? "A moderator took it down.", href: "/me/letters" });
  }
  queueChanged();
  return { id };
}
export async function reportLetter(viewer: Viewer, id: string, note: string) {
  const letter = await db.comicLetter.findUnique({ where: { id }, select: { runId: true, status: true, authorId: true, reportedAt: true, run: { select: { ownerId: true } } } });
  if (!letter || (letter.status !== "PUBLISHED" && letter.run.ownerId !== viewer.id)) throw new ApiError(404, "That letter does not exist.");
  await requireReadable(letter.runId, viewer);
  if (letter.authorId === viewer.id) throw new ApiError(409, "This is your own letter. You can take it back instead.");
  if (!letter.reportedAt) await db.comicLetter.update({ where: { id }, data: { reportedAt: new Date(), reportedById: viewer.id, reportNote: note } });
  queueChanged();
  return { ok: true };
}
/** A moderator looked at it, and it is fine. */
export async function keepLetter(viewer: Viewer, id: string) {
  const { count } = await db.comicLetter.updateMany({ where: { id, reportedAt: { not: null } }, data: { reportedAt: null, reportedById: null, reportNote: null } });
  if (count === 0) throw new ApiError(409, "Another moderator dealt with this letter already.");
  await audit(viewer.id, { targetType: "COMIC_LETTER", targetId: id, action: "COMIC_LETTER_KEEP" });
  queueChanged();
  return { id };
}

const letterSelect = {
  id: true,
  runId: true,
  subject: true,
  body: true,
  status: true,
  response: true,
  publishedAt: true,
  createdAt: true,
  reportedAt: true,
  issue: { select: { id: true, issueNumber: true } },
  wins: { select: { month: true } },
  author: { select: { id: true, username: true, avatarUrl: true, activePhone: { select: { handle: true, bio: true, closedAt: true } } } },
} satisfies Prisma.ComicLetterSelect;
type Row = Prisma.ComicLetterGetPayload<{ select: typeof letterSelect }>;
export type LetterView = Omit<Row, "author" | "wins"> & { author: { id: string; username: string; avatarUrl: string | null }; /** What their phone says about them, the way old letters pages gave a town. */ from: string | null; won: string | null };
const show = ({ author: { activePhone, ...author }, wins, ...l }: Row): LetterView => ({ ...l, author, from: activePhone && !activePhone.closedAt ? activePhone.bio?.replace(/\s+/g, " ").trim().slice(0, 60) || `@${activePhone.handle}` : null, won: wins[0]?.month ?? null });

export async function printedLetters(runId: string, take = 60) {
  return (await db.comicLetter.findMany({ where: { runId, status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, take, select: letterSelect })).map(show);
}
export async function letterBox(viewer: Viewer, runId: string) {
  const run = await db.comicRun.findUnique({ where: { id: runId }, select: { ownerId: true, deletedAt: true } });
  if (!run || run.deletedAt || run.ownerId !== viewer.id) return null;
  return (await db.comicLetter.findMany({ where: { runId }, orderBy: { createdAt: "desc" }, take: 200, select: letterSelect })).map(show);
}
export async function myLetters(viewer: Viewer) {
  const rows = await db.comicLetter.findMany({ where: { authorId: viewer.id, run: { deletedAt: null } }, orderBy: { createdAt: "desc" }, take: 100, select: { ...letterSelect, run: { select: { title: true } } } });
  return rows.map(({ run, ...l }) => ({ ...show(l), runTitle: run.title }));
}
