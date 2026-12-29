import { ApiError } from "../api";
import { db } from "../db";
import type { Prisma } from "../../generated/prisma/client";
import { crossovers, genresOf } from "./kinds";
import { coverSelect, showCover } from "./covers";

/** What the moderators have on their desk from the comic rack: comics, pictures and ads for them, letters somebody reported, and No-Prizes. */
const BOOSTERS_FIRST = { boosterTier: "desc" } as const;
const WAITING_RUN = { status: "SUBMITTED", deletedAt: null } satisfies Prisma.ComicRunWhereInput;
const WAITING_AD = { moderationStatus: "PENDING", run: { deletedAt: null } } satisfies Prisma.ComicHouseAdWhereInput;
const who = { select: { id: true, username: true, boosterTier: true } } as const;

export async function comicsWaiting() {
  const [runs, pictures, ads, letters, noPrizes] = await Promise.all([
    db.comicRun.count({ where: WAITING_RUN }),
    db.comicPicture.count({ where: { moderationStatus: "PENDING" } }),
    db.comicHouseAd.count({ where: WAITING_AD }),
    db.comicLetter.count({ where: { reportedAt: { not: null } } }),
    db.comicNoPrize.count({ where: { status: "SUBMITTED" } }),
  ]);
  return { comics: runs + letters, comicArt: pictures + ads, noPrizes };
}

export async function comicQueue(take: number, viewer: Parameters<typeof showCover>[1]) {
  const [runs, pictures, ads, letters, noPrizes] = await Promise.all([
    db.comicRun.findMany({
      where: WAITING_RUN,
      orderBy: [{ owner: BOOSTERS_FIRST }, { submittedAt: "asc" }],
      take,
      select: { id: true, title: true, subtitle: true, type: true, codeRating: true, blurb: true, tags: true, faction: true, wordCount: true, issueCount: true, submittedAt: true, updatedAt: true, soapboxTitle: true, soapboxBody: true, owner: who, cover: { select: coverSelect }, issues: { orderBy: { issueNumber: "asc" }, take: 20, select: { id: true, issueNumber: true, title: true, wordCount: true, nextIssueTeaser: true, thread: { select: { id: true, title: true } } } } },
    }),
    db.comicPicture.findMany({ where: { moderationStatus: "PENDING" }, orderBy: [{ owner: BOOSTERS_FIRST }, { createdAt: "asc" }], take, select: { id: true, use: true, file: true, width: true, height: true, alt: true, createdAt: true, updatedAt: true, owner: who } }),
    db.comicHouseAd.findMany({ where: WAITING_AD, orderBy: [{ run: { owner: BOOSTERS_FIRST } }, { createdAt: "asc" }], take, select: { id: true, headline: true, body: true, createdAt: true, updatedAt: true, picture: { select: { file: true, width: true, height: true, alt: true } }, run: { select: { id: true, title: true, owner: who } } } }),
    db.comicLetter.findMany({ where: { reportedAt: { not: null } }, orderBy: { reportedAt: "asc" }, take, select: { id: true, subject: true, body: true, status: true, response: true, reportedAt: true, reportNote: true, author: who, reportedBy: { select: { username: true } }, run: { select: { id: true, title: true } } } }),
    db.comicNoPrize.findMany({ where: { status: "SUBMITTED" }, orderBy: [{ reporter: BOOSTERS_FIRST }, { createdAt: "asc" }], take, select: { id: true, description: true, explanation: true, createdAt: true, reporter: who, run: { select: { id: true, title: true } }, issue: { select: { issueNumber: true } } } }),
  ]);
  return {
    runs: runs.map(({ cover, tags, ...r }) => ({ ...r, genres: genresOf(tags), crossovers: crossovers(tags).length, cover: showCover(cover, viewer) })),
    pictures,
    ads,
    letters,
    noPrizes,
  };
}
export type ComicQueue = Awaited<ReturnType<typeof comicQueue>>;

const handled = () => new ApiError(409, "This one was already handled, or its owner changed it while you were reading. Reload to see where it stands.");
/** Where the owner of a picture goes to put something right. */
async function placeOf(pictureId: string) {
  const [cover, splash, pin, ad, imprint] = await Promise.all([
    db.comicCover.findFirst({ where: { artId: pictureId }, select: { id: true } }),
    db.comicSplash.findFirst({ where: { pictureId }, select: { issue: { select: { runId: true } } } }),
    db.comicPinUp.findFirst({ where: { pictureId }, select: { issue: { select: { runId: true } } } }),
    db.comicHouseAd.findFirst({ where: { pictureId }, select: { runId: true } }),
    db.comicSubImprint.findFirst({ where: { logoId: pictureId }, select: { id: true } }),
  ]);
  const runId = splash?.issue.runId ?? pin?.issue.runId ?? ad?.runId;
  return cover ? `/comics/covers/${cover.id}` : runId ? `/comics/runs/${runId}/interior` : imprint ? "/me/shelf#imprints" : "/me/shelf";
}
/** The verdict on a picture. One that is up can be sent back as well. */
export async function judgePicture(id: string, status: "APPROVED" | "DENIED", comment: string | null, seen?: Date) {
  const picture = await db.comicPicture.findUnique({ where: { id }, select: { ownerId: true } });
  if (!picture) throw new ApiError(404, "That picture no longer exists.");
  const { count } = await db.comicPicture.updateMany({ where: { id, moderationStatus: status === "APPROVED" ? { not: "APPROVED" } : { not: "DENIED" }, updatedAt: seen }, data: { moderationStatus: status, modComment: comment } });
  if (count === 0) throw handled();
  if (status === "DENIED") await db.user.update({ where: { id: picture.ownerId }, data: { comicDeniedAt: new Date() } });
  return { owner: picture.ownerId, title: "a picture for your comics", href: await placeOf(id) };
}
export async function judgeAd(id: string, status: "APPROVED" | "DENIED", comment: string | null, seen?: Date) {
  const ad = await db.comicHouseAd.findUnique({ where: { id }, select: { headline: true, runId: true, run: { select: { ownerId: true } } } });
  if (!ad) throw new ApiError(404, "That ad no longer exists.");
  const { count } = await db.comicHouseAd.updateMany({ where: { id, moderationStatus: status === "APPROVED" ? { not: "APPROVED" } : { not: "DENIED" }, updatedAt: seen }, data: { moderationStatus: status, modComment: comment } });
  if (count === 0) throw handled();
  if (status === "DENIED") await db.user.update({ where: { id: ad.run.ownerId }, data: { comicDeniedAt: new Date() } });
  return { owner: ad.run.ownerId, title: `the ad "${ad.headline}"`, href: `/comics/runs/${ad.runId}/interior` };
}
