import type { z } from "zod";
import { ApiError } from "../api";
import { bareText } from "../bare-text";
import { db, type Tx } from "../db";
import { audit } from "../moderation";
import { notify, queueChanged } from "../notify";
import { newComic } from "../phone/newsroom";
import { takeToken } from "../rate-limit";
import type { Viewer } from "../roles";
import { checkPlace } from "../atlas/places";
import { addRunEvent } from "../timeline/events";
import type { Prisma } from "../../generated/prisma/client";
import { goneRun, isMine, requireMine, trustedWithComics } from "./access";
import { forgetFaces, registerFaces } from "./count";
import { firstCover } from "./covers";
import { DEFAULT_PRESET, readDress } from "./interior";
import { addThreads } from "./issues";
import { COMICS, crossovers, crossoverTag, genresOf, isLive, LIVE, type RunStatus } from "./kinds";
import { readPreset } from "./presets";
import { printLater } from "./print";
import type { NewRun, runPatchSchema } from "./schemas";
import { reweave } from "./weave";

/** The life of a comic, from an empty first page to the back issues. */
export const runHref = (id: string) => `/comics/runs/${id}`;
const DAY = 24 * 60 * 60_000;

/** The links on the form: a team that is there, an imprint of their own, and crossovers with comics that are out. */
async function checkRun(tx: Tx, viewer: Viewer, ownerId: string, input: { faction?: string | null; subImprintId?: string | null; crossovers?: string[]; locationRegionId?: string | null }, runId?: string) {
  if (input.faction && !(await tx.faction.count({ where: { slug: input.faction } }))) throw new ApiError(422, "That team is not on the forum.", { faction: "Choose a team from the list." });
  await checkPlace(input.locationRegionId);
  if (input.subImprintId && !(await tx.comicSubImprint.count({ where: { id: input.subImprintId, ownerId } }))) throw new ApiError(422, "That imprint is not one of yours.", { subImprintId: "Choose one of your imprints." });
  const others = input.crossovers ?? [];
  if (others.length > 0) {
    if (runId && others.includes(runId)) throw new ApiError(422, "A comic cannot cross over with itself.", { crossovers: "Choose another comic." });
    const known = runId ? crossovers((await tx.comicRun.findUniqueOrThrow({ where: { id: runId }, select: { tags: true } })).tags) : [];
    const added = others.filter((id) => !known.includes(id));
    if (added.length > 0 && (await tx.comicRun.count({ where: { id: { in: added }, deletedAt: null, OR: [{ status: { in: [...LIVE] } }, { ownerId: viewer.id }] } })) < new Set(added).size) throw new ApiError(422, "One of those crossovers is not out any more.", { crossovers: "Choose comics that are out." });
  }
}

export async function createRun(viewer: Viewer, input: NewRun) {
  if (!takeToken(`comic-run:${viewer.id}`, 10, 60 * 60_000)) throw new ApiError(429, "That is a lot of new comics for one hour. Try again later.");
  const { genres, crossovers: others, preset: presetKey, template, threads, ...fields } = input;
  const made = await db.$transaction(async (tx) => {
    if ((await tx.comicRun.count({ where: { ownerId: viewer.id, deletedAt: null } })) >= COMICS.runs) throw new ApiError(409, `You have ${COMICS.runs} comics already.`);
    await checkRun(tx, viewer, viewer.id, input);
    const row = presetKey ? await tx.comicInteriorPreset.findUnique({ where: { key: presetKey } }) : null;
    const preset = readPreset(row ?? { ...DEFAULT_PRESET, config: { interior: DEFAULT_PRESET.config, dress: DEFAULT_PRESET.dress } });
    const run = await tx.comicRun.create({
      data: { ...fields, ownerId: viewer.id, tags: [...genres, ...others.map(crossoverTag)], houseStylePreset: preset.key, interior: preset.interior as unknown as Prisma.InputJsonValue, tradeDress: readDress(preset.dress), credits: { create: { userId: viewer.id, role: "WRITER" } } },
    });
    const coverId = await firstCover(tx, run, template);
    const told = await addThreads(tx, viewer, run, threads);
    return { id: run.id, coverId, told };
  });
  for (const tell of made.told) await tell();
  return { id: made.id, coverId: made.coverId };
}

export async function updateRun(viewer: Viewer, id: string, input: z.output<typeof runPatchSchema>) {
  const { genres, crossovers: others, status, bible, coverId, ...fields } = input;
  const reprint = await db.$transaction(async (tx) => {
    const run = await requireMine(tx, viewer, id);
    await checkRun(tx, viewer, run.ownerId, input, id);
    if (coverId && !(await tx.comicCover.count({ where: { id: coverId, ownerId: run.ownerId } }))) throw new ApiError(422, "That cover is not one of yours.");
    if (input.type === "ONE_SHOT" && run.issueCount > 1) throw new ApiError(409, "A one-shot has one issue, and this has more.", { type: "Choose another kind, or take issues out first." });
    if (status && !isLive(run.status)) throw new ApiError(409, "This comic is not out yet. Send it to the editors first.");
    const tags = genres || others ? [...(genres ?? genresOf(run.tags)), ...(others ?? crossovers(run.tags)).map(crossoverTag)] : undefined;
    const completedAt = !status ? undefined : status === "COMPLETED" ? (run.completedAt ?? new Date()) : null;
    await tx.comicRun.update({ where: { id }, data: { ...fields, coverId, tags, status, completedAt, seriesBible: bible } });
    if (input.locationRegionId !== undefined) await tx.timelineEvent.updateMany({ where: { runId: id, type: "RUN_EVENT" }, data: { locationRegionId: input.locationRegionId } });
    return (input.codeRating && input.codeRating !== run.codeRating) || (input.type && input.type !== run.type) || (input.subImprintId !== undefined && input.subImprintId !== run.subImprintId);
  });
  if (reprint) printLater({ runId: id });
  return { id };
}

/** Off to the editors. Whoever has shown that they know their way around goes straight to the printer. */
export async function submitRun(viewer: Viewer, id: string): Promise<{ status: RunStatus }> {
  const trusted = await trustedWithComics(db, viewer);
  await db.$transaction(async (tx) => {
    const run = await requireMine(tx, viewer, id);
    if (run.status !== "DRAFT") throw new ApiError(409, run.status === "SUBMITTED" ? "The editors have it already." : "This comic is out already.");
    if (run.issueCount === 0) throw new ApiError(422, "Add at least one issue first.");
    if (run.wordCount === 0) throw new ApiError(422, "There is nothing to read in it yet.");
    const { count } = await tx.comicRun.updateMany({ where: { id, status: "DRAFT" }, data: { status: "SUBMITTED", submittedAt: new Date(), modComment: null } });
    if (count === 0) throw new ApiError(409, "The editors have it already.");
  });
  if (trusted) return publishRun(id);
  queueChanged();
  return { status: "SUBMITTED" };
}
export async function withdrawRun(viewer: Viewer, id: string) {
  await requireMine(db, viewer, id);
  const { count } = await db.comicRun.updateMany({ where: { id, status: "SUBMITTED" }, data: { status: "DRAFT", submittedAt: null } });
  if (count === 0) throw new ApiError(409, "The editors do not have it. Reload to see where it stands.");
  queueChanged();
  return { status: "DRAFT" as const };
}

/** Where a finished story goes on the Time Stream: the era that has no end, which is now. */
async function toStream(id: string) {
  const [run, era] = await Promise.all([
    db.comicRun.findUnique({ where: { id }, select: { id: true, ownerId: true, title: true, subtitle: true, blurb: true, codeRating: true, faction: true, locationRegionId: true, issues: { select: { thread: { select: { posts: { where: { moderationStatus: "APPROVED", characterId: { not: null }, character: { approved: true } }, distinct: ["characterId"], select: { characterId: true } } } } } } } }),
    db.timelineEra.findFirst({ where: { protected: true }, select: { id: true } }),
  ]);
  if (!run || !era) return;
  const characterIds = [...new Set(run.issues.flatMap((i) => i.thread.posts.map((p) => p.characterId!)))].slice(0, 20);
  await addRunEvent({ id, ownerId: run.ownerId, eraId: era.id, title: run.title.slice(0, 120), description: run.codeRating === "ADULTS_ONLY" ? "This happened in a comic for adults only. What it was about, only its readers know." : bareText(run.blurb).slice(0, 1000), characterIds, faction: run.faction ?? undefined, locationRegionId: run.locationRegionId });
}
/** Off the shelves, off the stream. Unless history was built on it: then the event stays, without its comic. */
const offStream = (tx: Tx | typeof db, runId: string) => tx.timelineEvent.deleteMany({ where: { runId, type: "RUN_EVENT", pinned: false, effects: { none: {} }, spawnedBranch: null } });

/** On the shelves, and everything that follows from that: the registry, the Time Stream and the news. */
export async function publishRun(id: string, seen?: Date): Promise<{ status: RunStatus }> {
  const { first } = await db.$transaction(async (tx) => {
    const run = await tx.comicRun.findUnique({ where: { id }, select: { canonizedAt: true, cover: { select: { artId: true } }, issues: { select: { thread: { select: { createdAt: true } } } } } });
    if (!run) throw goneRun();
    const startedAt = run.issues.map((i) => i.thread.createdAt).sort((a, b) => a.getTime() - b.getTime())[0];
    const now = new Date();
    const { count } = await tx.comicRun.updateMany({ where: { id, status: "SUBMITTED", deletedAt: null, issueCount: { gt: 0 }, updatedAt: seen }, data: { status: "CANON", canonizedAt: run.canonizedAt ?? now, newestAt: now, startedAt, modComment: null } });
    if (count === 0) throw new ApiError(409, "This one was already handled, or its owner changed it while you were reading. Reload to see where it stands.");
    await tx.comicIssue.updateMany({ where: { runId: id, publishedAt: null }, data: { publishedAt: now } });
    // Whoever said yes to the comic was looking at its cover.
    if (run.cover?.artId) await tx.comicPicture.updateMany({ where: { id: run.cover.artId, moderationStatus: "PENDING" }, data: { moderationStatus: "APPROVED" } });
    await registerFaces(tx, id);
    return { first: !run.canonizedAt };
  });
  reweave();
  // The comic is out, whatever happens to the announcements.
  await toStream(id).catch((e) => console.error("A comic could not reach the Time Stream:", e));
  if (first) await newComic(id);
  printLater({ runId: id });
  return { status: "CANON" };
}

/** Back to its owner, with a word about why. It works for one that waits, and for one that is out. */
export async function sendBackRun(id: string, comment: string | null, seen?: Date) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.comicRun.updateMany({ where: { id, status: { not: "DRAFT" }, deletedAt: null, updatedAt: seen }, data: { status: "DRAFT", submittedAt: null, modComment: comment } });
    if (count === 0) throw new ApiError(409, "This one was already handled, or its owner changed it while you were reading. Reload to see where it stands.");
    const { ownerId } = await tx.comicRun.findUniqueOrThrow({ where: { id }, select: { ownerId: true } });
    await tx.user.update({ where: { id: ownerId }, data: { comicDeniedAt: new Date() } });
    await forgetFaces(tx, { runId: id });
    await offStream(tx, id);
  });
  reweave();
}

/** Off the shelves. Its threads stay where they are, and for thirty days it can come back. */
export async function deleteRun(viewer: Viewer, id: string) {
  const run = await requireMine(db, viewer, id);
  await db.$transaction(async (tx) => {
    const { count } = await tx.comicRun.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date() } });
    if (count === 0) throw new ApiError(409, "This comic is deleted already.");
    await forgetFaces(tx, { runId: id });
    await offStream(tx, id);
  });
  reweave();
  if (run.ownerId !== viewer.id) {
    await audit(viewer.id, { targetType: "COMIC_RUN", targetId: id, action: "COMIC_DELETE", comment: run.title });
    await notify(run.ownerId, { type: "MODERATION", title: `An admin took "${run.title}" off the rack`, body: `You can bring it back for ${COMICS.restoreDays} days.`, href: "/me/shelf" });
  }
  queueChanged();
  return { id };
}
export const restoreBy = (deletedAt: Date) => new Date(deletedAt.getTime() + COMICS.restoreDays * DAY);
export async function restoreRun(viewer: Viewer, id: string) {
  const run = await db.comicRun.findUnique({ where: { id }, select: { ownerId: true, status: true, deletedAt: true } });
  if (!run || !isMine(run, viewer)) throw goneRun();
  if (!run.deletedAt) throw new ApiError(409, "This comic is not deleted.");
  if (restoreBy(run.deletedAt) < new Date()) throw new ApiError(410, `It has been more than ${COMICS.restoreDays} days, so this one is gone for good.`);
  if ((await db.comicRun.count({ where: { ownerId: run.ownerId, deletedAt: null } })) >= COMICS.runs) throw new ApiError(409, `You have ${COMICS.runs} comics already. Delete another one first.`);
  await db.$transaction(async (tx) => {
    await tx.comicRun.update({ where: { id }, data: { deletedAt: null } });
    await registerFaces(tx, id);
  });
  reweave();
  if (isLive(run.status)) await toStream(id);
  queueChanged();
  return { id };
}

/** For good: the comic with its letters, its subscribers and its prints. The threads and the designs stay. */
async function erase(id: string) {
  await db.$transaction(async (tx) => {
    await forgetFaces(tx, { runId: id });
    await offStream(tx, id);
    await tx.comicRun.delete({ where: { id } });
  });
}
export async function eraseRun(viewer: Viewer, id: string) {
  if (viewer.role !== "ADMIN") throw new ApiError(403, "Only admins can delete a comic for good.");
  const run = await db.comicRun.findUnique({ where: { id }, select: { title: true, ownerId: true } });
  if (!run) throw goneRun();
  await erase(id);
  await audit(viewer.id, { targetType: "COMIC_RUN", targetId: id, action: "COMIC_HARD_DELETE", comment: run.title });
  if (run.ownerId !== viewer.id) await notify(run.ownerId, { type: "MODERATION", title: `An admin deleted "${run.title}"`, body: "The threads are still there. Only the comic is gone.", href: "/me/shelf" });
  queueChanged();
  return { id };
}
/** Comics that were deleted a month ago, and whose owner did not come back for them. */
export async function sweepRuns(now = new Date()) {
  const old = await db.comicRun.findMany({ where: { deletedAt: { lt: new Date(now.getTime() - COMICS.restoreDays * DAY) } }, select: { id: true }, take: 50 });
  for (const { id } of old) await erase(id);
  return old.length;
}
