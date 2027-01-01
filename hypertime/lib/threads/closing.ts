import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { visibleThreads } from "../forum";
import { notify, threadChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import { playerOf, STILL_IN, WHOSE } from "./parts";
import { ENDING, mayReopen, type Ending, type LockedHow } from "./turns";

/** Everybody who still has a character in the scene, and whoever started the thread. */
async function company(threadId: string, authorId: string, except: string) {
  const cast = await db.threadParticipant.findMany({ where: { threadId, ...STILL_IN }, select: WHOSE });
  return [...new Set([...cast.map(playerOf), authorId])].filter((id) => id !== except);
}

const load = async (viewer: Viewer, id: string) => {
  const thread = await db.thread.findFirst({ where: { AND: [{ id }, visibleThreads(viewer)] }, select: { id: true, title: true, authorId: true, locked: true, lockedHow: true, lockedById: true, lockedAt: true, ending: true } });
  if (!thread) throw new ApiError(404, "That thread does not exist.");
  return thread;
};
const log = (tx: Tx, viewer: Viewer, threadId: string, action: "THREAD_SELF_LOCK" | "THREAD_MOD_LOCK" | "THREAD_UNLOCK", comment: string | null = null) => tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "THREAD", targetId: threadId, action, comment } });

/** Closes a thread. Whoever started it can, and moderators can close any. */
export async function lockThread(viewer: Viewer, id: string, input: { ending?: Ending | null; closing?: string | null } = {}) {
  const thread = await load(viewer, id);
  const own = thread.authorId === viewer.id;
  if (!own && !isMod(viewer)) throw new ApiError(403, "Only the person who started this thread can lock it, or a moderator.");
  // Otherwise somebody could lock their way out of a fight they are losing.
  if (!isMod(viewer) && (await db.encounter.count({ where: { threadId: id, status: { in: ["CHALLENGED", "ACTIVE"] } } })) > 0) throw new ApiError(409, "There is a fight open in this thread. Finish it or call it off first.");
  const [ending, closing] = [input.ending ?? null, input.closing?.trim() || null];
  await db.$transaction(async (tx) => {
    const { count } = await tx.thread.updateMany({ where: { id, locked: false }, data: { locked: true, lockedHow: (own ? "AUTHOR" : "STAFF") satisfies LockedHow, lockedById: viewer.id, lockedAt: new Date(), ending, closing } });
    if (count === 0) throw new ApiError(409, "This thread is locked already.");
    await log(tx, viewer, id, own ? "THREAD_SELF_LOCK" : "THREAD_MOD_LOCK", closing);
  });
  const body = [own ? `${viewer.username} closed the story${ending ? `: ${ending === "THE_END" ? "the end" : "to be continued"}` : ""}.` : `${viewer.username}, a moderator, locked it${ending ? `: ${ENDING[ending].words.toLowerCase()}` : ""}.`, closing && `“${closing}”`].filter(Boolean).join("\n\n");
  for (const userId of await company(id, thread.authorId, viewer.id)) await notify(userId, { type: "THREAD", title: `"${thread.title}" is locked`, body, href: `/threads/${id}#end` });
  threadChanged(id);
  return { locked: true };
}

/** Opens it again. Its author has a day to think better of it, and moderators always can. */
export async function unlockThread(viewer: Viewer, id: string) {
  const thread = await load(viewer, id);
  if (!thread.locked) throw new ApiError(409, "This thread is open already.");
  const { may, why } = mayReopen(thread, viewer);
  if (!may) throw new ApiError(403, why!);
  await db.$transaction(async (tx) => {
    const { count } = await tx.thread.updateMany({ where: { id, locked: true }, data: { locked: false, lockedHow: null, lockedById: null, lockedAt: null, ending: null, closing: null, reopenedAt: new Date() } });
    if (count === 0) throw new ApiError(409, "This thread is open already.");
    await log(tx, viewer, id, "THREAD_UNLOCK");
  });
  for (const userId of await company(id, thread.authorId, viewer.id)) await notify(userId, { type: "THREAD", title: `"${thread.title}" is open again`, body: `${viewer.username} opened it, so the story can go on.`, href: `/threads/${id}` });
  threadChanged(id);
  return { locked: false };
}

/** Nobody has answered in a week. Its author can open it again whenever they like, and then the week starts over. */
export async function lockQuiet(thread: { id: string; title: string; authorId: string }, days: number) {
  const { count } = await db.thread.updateMany({ where: { id: thread.id, locked: false }, data: { locked: true, lockedHow: "QUIET" satisfies LockedHow, lockedById: null, lockedAt: new Date(), ending: null, closing: null } });
  if (count === 0) return false;
  await notify(thread.authorId, { type: "THREAD", title: "Your thread was locked", body: `"${thread.title}" had no replies for ${days} days. You can open it again from the thread.`, href: `/threads/${thread.id}` });
  threadChanged(thread.id);
  return true;
}

// ---- One thread after another

/** The thread a new one goes on from. Only its author can continue it, or a moderator, and only once. */
export async function mayContinue(viewer: Viewer, id: string) {
  const thread = await db.thread.findFirst({ where: { AND: [{ id }, visibleThreads(viewer)] }, select: { id: true, title: true, category: true, authorId: true, nextId: true } });
  if (!thread) throw new ApiError(404, "The thread you want to go on from does not exist.");
  if (thread.authorId !== viewer.id && !isMod(viewer)) throw new ApiError(403, "Only the person who started a thread can go on with it in a new one.");
  if (thread.nextId) throw new ApiError(409, `"${thread.title}" goes on in another thread already.`);
  return thread;
}
/** What came before this thread, and what comes after it, as far as this viewer may see them. */
export async function neighbours(viewer: Viewer | null, thread: { id: string; nextId: string | null }) {
  const find = (where: object) => db.thread.findFirst({ where: { AND: [where, visibleThreads(viewer)] }, select: { id: true, title: true } });
  const [next, before] = await Promise.all([thread.nextId ? find({ id: thread.nextId }) : null, find({ nextId: thread.id })]);
  return { next, before };
}
/** Ties the two together and tells everybody from the first part where the story is now. */
export async function linkNext(viewer: Viewer, before: { id: string; title: string; authorId: string }, next: { id: string; title: string }) {
  const { count } = await db.thread.updateMany({ where: { id: before.id, nextId: null }, data: { nextId: next.id } });
  if (count === 0) return;
  for (const userId of await company(before.id, before.authorId, viewer.id)) await notify(userId, { type: "THREAD", title: "The story goes on", body: `"${before.title}" continues in "${next.title}".`, href: `/threads/${next.id}` });
  threadChanged(before.id);
}

