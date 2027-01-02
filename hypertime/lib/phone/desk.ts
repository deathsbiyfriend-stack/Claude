import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { db } from "../db";
import { audit } from "../moderation";
import { queueChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import { note } from "./notes";
import { commentUp, published } from "./pulse";
import { shownIn, shownSelect, type ReportKind, type Snapshot } from "./reports";
import { readPhoneSwitches } from "./state";
import { faceSelect, toFace, type Face } from "./view";
import { cut } from "./words";

/** The phone, seen from the moderators' desk. */
const player = { ...faceSelect, character: { select: { portraitUrl: true, user: { select: { id: true, username: true, boosterTier: true } } } } } satisfies Prisma.PhoneAccountSelect;
const boostersFirst = { character: { user: { boosterTier: "desc" } } } as const;

export type PulseItem = { what: "post" | "comment" | "status"; id: string; face: Face; player: string | null; booster: number; text: string; images: string[]; options: string[]; friends: boolean; at: string; mine: boolean };
export type ReportItem = { id: string; kind: ReportKind; reason: string; at: string; reporter: string | null; reported: { id: string; username: string } | null; snapshot: Snapshot };

/** Waiting for somebody to read it, which only happens while an admin has asked for that, and what players have reported. */
export async function phoneQueue(viewer: Viewer) {
  const pending = { moderationStatus: "PENDING" } as const;
  const [switches, posts, comments, statuses, reports] = await Promise.all([
    readPhoneSwitches(),
    db.pulsePost.findMany({ where: pending, orderBy: [{ author: boostersFirst }, { createdAt: "asc" }], take: 50, include: { author: { select: player }, images: { orderBy: { place: "asc" }, select: shownSelect }, poll: { select: { options: { orderBy: { order: "asc" }, select: { label: true } } } } } }),
    db.pulseComment.findMany({ where: pending, orderBy: [{ author: boostersFirst }, { createdAt: "asc" }], take: 50, include: { author: { select: player }, image: { select: shownSelect } } }),
    db.pulseStatus.findMany({ where: { ...pending, expiresAt: { gt: new Date() } }, orderBy: [{ account: boostersFirst }, { createdAt: "asc" }], take: 50, include: { account: { select: player }, image: { select: shownSelect } } }),
    db.phoneReport.findMany({ where: { closedAt: null }, orderBy: { createdAt: "asc" }, take: 50, include: { reporter: { select: { username: true } }, reported: { select: { id: true, username: true } } } }),
  ]);
  const item = (what: PulseItem["what"], a: (typeof posts)[number]["author"], r: { id: string; content: string; createdAt: Date }, more: Partial<PulseItem>): PulseItem => {
    const user = a.character?.user ?? null;
    return { what, id: r.id, face: toFace(a), player: user?.username ?? null, booster: user?.boosterTier ?? 0, text: r.content, images: [], options: [], friends: false, at: r.createdAt.toISOString(), mine: user?.id === viewer.id && viewer.role !== "ADMIN", ...more };
  };
  return {
    readFirst: switches.readFirst,
    posts: posts.map((p) => item("post", p.author, p, { images: shownIn(p.images), options: p.poll?.options.map((o) => o.label) ?? [], friends: p.visibility === "FRIENDS" })),
    comments: comments.map((c) => item("comment", c.author, c, { images: shownIn(c.image ? [c.image] : []) })),
    statuses: statuses.map((s) => item("status", s.account, s, { images: shownIn(s.image ? [s.image] : []), friends: s.visibility === "FRIENDS" })),
    reports: reports.map((r): ReportItem => ({ id: r.id, kind: r.kind as ReportKind, reason: r.reason, at: r.createdAt.toISOString(), reporter: r.reporter?.username ?? null, reported: r.reported, snapshot: r.snapshot as unknown as Snapshot })),
  };
}
export type PhoneQueue = Awaited<ReturnType<typeof phoneQueue>>;

export const pulseReviewSchema = z.object({ what: z.enum(["post", "comment", "status"]), id: z.uuid(), action: z.enum(["APPROVE", "DENY"]), comment: z.string().trim().max(1000).default("") });

/** Lets something onto Pulse, takes it down again, or puts it back. Whoever wrote it is told why. */
export async function reviewPulse(viewer: Viewer, input: z.output<typeof pulseReviewSchema>, fromReport = false) {
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can do that.");
  const { what, id, comment } = input;
  const status = input.action === "APPROVE" ? ("APPROVED" as const) : ("DENIED" as const);
  if (status === "DENIED" && comment.length < 5) throw new ApiError(422, "Say why, in a few words. They will read it.", { comment: "Say why, in a few words." });
  const holder = { select: { id: true, character: { select: { user: { select: { id: true, role: true } } } } } } as const;
  const row = what === "post" ? await db.pulsePost.findUnique({ where: { id }, include: { author: holder } }) : what === "comment" ? await db.pulseComment.findUnique({ where: { id }, include: { author: holder } }) : await db.pulseStatus.findUnique({ where: { id }, include: { account: holder } });
  if (!row) throw new ApiError(404, "It is gone already.");
  const author = "author" in row ? row.author : row.account;
  const user = author.character?.user ?? null;
  if (user?.id === viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "Ask another moderator to decide on your own.");
  if (user?.role === "ADMIN" && viewer.role !== "ADMIN") throw new ApiError(403, "Only an admin can take down an admin’s post.");
  // The first look puts it up. After that it can come down, and go up again.
  const change = { where: { id, moderationStatus: { not: status } }, data: { moderationStatus: status, modComment: comment || null } };
  const { count } = what === "post" ? await db.pulsePost.updateMany(change) : what === "comment" ? await db.pulseComment.updateMany(change) : await db.pulseStatus.updateMany(change);
  if (count === 0 && !fromReport) throw new ApiError(409, "Another moderator has handled this one.");
  if (count === 0) return { status };
  const payload = "postId" in row ? { postId: row.postId, commentId: id } : what === "post" ? { postId: id } : { statusId: id };
  await note(author.id, { type: status === "APPROVED" ? "POST_APPROVED" : "POST_DENIED", aboutId: id, payload: { ...payload, text: status === "DENIED" ? comment : cut(row.content, 100) } });
  if (status === "APPROVED" && row.moderationStatus === "PENDING") {
    if (what === "post") await published(id);
    if (what === "comment") await commentUp(id);
  }
  await audit(viewer.id, { targetType: `PULSE_${what.toUpperCase()}`, targetId: id, action: status === "DENIED" ? "PULSE_DOWN" : row.moderationStatus === "PENDING" ? "PULSE_UP" : "PULSE_BACK", comment: comment || null });
  queueChanged();
  return { status };
}
