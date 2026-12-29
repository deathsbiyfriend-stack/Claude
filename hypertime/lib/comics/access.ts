import { cache } from "react";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { isMod, type Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import { COMICS, isLive, LIVE } from "./kinds";

/** Who may see a comic, and who may change it. */

/** Whether they have said that they are 18 or older, which comics marked Adults Only ask for. */
export const isAdult = cache(async (viewer: Pick<Viewer, "id"> | null) => (viewer ? !!(await db.user.findUnique({ where: { id: viewer.id }, select: { adultAt: true } }))?.adultAt : false));
export async function confirmAdult(viewer: Viewer) {
  await db.user.updateMany({ where: { id: viewer.id, adultAt: null }, data: { adultAt: new Date() } });
  return { ok: true };
}

/** Everything on the shelves that this reader may see. */
export const onShelf = (adult: boolean): Prisma.ComicRunWhereInput => ({ deletedAt: null, status: { in: [...LIVE] }, codeRating: adult ? undefined : { not: "ADULTS_ONLY" } });
/** An issue whose thread was taken down is not there either. */
export const readable = { thread: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } } } satisfies Prisma.ComicIssueWhereInput;

export const accessSelect = { id: true, title: true, ownerId: true, status: true, codeRating: true, deletedAt: true, credits: { select: { userId: true } } } satisfies Prisma.ComicRunSelect;
type Access = Prisma.ComicRunGetPayload<{ select: typeof accessSelect }>;

export const isMine = (run: { ownerId: string }, viewer: Pick<Viewer, "id" | "role"> | null) => !!viewer && (run.ownerId === viewer.id || viewer.role === "ADMIN");
const worksOnIt = (run: Access, viewer: Pick<Viewer, "id" | "role"> | null) => !!viewer && (run.ownerId === viewer.id || isMod(viewer) || run.credits.some((c) => c.userId === viewer.id));

/** "open", "adult" when they have to say that they are 18 first, or null when there is nothing here for them. */
export async function seeRun(run: Access | null, viewer: Viewer | null): Promise<"open" | "adult" | null> {
  if (!run) return null;
  if (worksOnIt(run, viewer)) return run.deletedAt && run.ownerId !== viewer!.id && !isMod(viewer) ? null : "open";
  if (run.deletedAt || !isLive(run.status)) return null;
  return run.codeRating !== "ADULTS_ONLY" || (await isAdult(viewer)) ? "open" : "adult";
}
export async function requireReadable(runId: string, viewer: Viewer | null) {
  const run = await db.comicRun.findUnique({ where: { id: runId }, select: accessSelect });
  const see = await seeRun(run, viewer);
  if (!see) throw new ApiError(404, "That comic does not exist.");
  if (see === "adult") throw new ApiError(403, "This comic is for adults only. Say that you are 18 or older first.");
  return run!;
}

export const goneRun = () => new ApiError(404, "That comic does not exist.");
/** The run, for its owner. An admin can fix anybody’s. */
export async function requireMine(tx: Tx | typeof db, viewer: Viewer, runId: string) {
  const run = await tx.comicRun.findUnique({ where: { id: runId } });
  if (!run || (run.deletedAt && !isMine(run, viewer))) throw goneRun();
  if (!isMine(run, viewer)) throw new ApiError(403, "Only the owner of this comic can change it.");
  if (run.deletedAt) throw new ApiError(409, "This comic is deleted. Bring it back first.");
  return run;
}
export async function requireMyIssue(tx: Tx | typeof db, viewer: Viewer, issueId: string) {
  const issue = await tx.comicIssue.findUnique({ where: { id: issueId } });
  if (!issue) throw new ApiError(404, "That issue does not exist.");
  return { issue, run: await requireMine(tx, viewer, issue.runId) };
}

/** Somebody who has shown that they know how things go here. A comic or a picture that is turned down starts the count again. */
export async function trustedWithComics(tx: Tx | typeof db, viewer: Pick<Viewer, "id" | "role">) {
  if (isMod(viewer)) return true;
  const { comicDeniedAt } = await tx.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { comicDeniedAt: true } });
  return (await tx.post.count({ where: { authorId: viewer.id, moderationStatus: "APPROVED", createdAt: comicDeniedAt ? { gt: comicDeniedAt } : undefined } })) >= COMICS.trustedPosts;
}

/** What was found, or the reason why there is nothing to show. */
export function orRefuse<T>(found: T | "adult" | null) {
  if (!found) throw goneRun();
  if (found === "adult") throw new ApiError(403, "This comic is for adults only. Say that you are 18 or older first.");
  return found as Exclude<T, "adult" | null>;
}
