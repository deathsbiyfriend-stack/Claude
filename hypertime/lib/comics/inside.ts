import type { z } from "zod";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { ownedFonts } from "../font-shop";
import { fontOf, mayUse } from "../fonts";
import { queueChanged } from "../notify";
import type { Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import { requireMine, requireMyIssue, trustedWithComics } from "./access";
import { fontsOf, PART_KEYS, readDress, readInterior, type Interior } from "./interior";
import { COMICS, LIVE } from "./kinds";
import { ownPicture } from "./pictures";
import { readPreset } from "./presets";
import { printLater } from "./print";
import type { adSchema, creditSchema, InteriorPatch, pinUpSchema, recapSchema, splashSchema } from "./schemas";

/** Everything between the covers: what each tab of the Interior Studio saves. */
const json = (v: unknown) => v as Prisma.InputJsonValue;

export async function saveInterior(viewer: Viewer, runId: string, input: InteriorPatch) {
  const reprint = await db.$transaction(async (tx) => {
    const run = await requireMine(tx, viewer, runId);
    const before = readInterior(run.interior);
    let interior: Interior = before;
    let dress = readDress(run.tradeDress);
    if (input.preset) {
      const row = await tx.comicInteriorPreset.findUnique({ where: { key: input.preset } });
      if (!row) throw new ApiError(422, "That house style does not exist.");
      const preset = readPreset(row);
      // A style changes how it looks, not what is in it.
      interior = { ...interior, page: preset.interior.page, lettering: preset.interior.lettering, house: preset.interior.house };
      dress = { ...dress, ...preset.dress };
    }
    if (input.parts) interior = { ...interior, ...Object.fromEntries(PART_KEYS.flatMap((k) => (input.parts![k] ? [[k, input.parts![k]]] : []))) };
    if (input.dress) dress = input.dress;
    await checkFonts(run.ownerId, interior, before);
    const others = interior.ads.others.filter((id) => !before.ads.others.includes(id));
    if (others.length > 0 && (others.includes(runId) || (await tx.comicRun.count({ where: { id: { in: others }, deletedAt: null, status: { in: [...LIVE] } } })) < others.length)) throw new ApiError(422, "Choose other comics that are out.", { ads: "Choose other comics that are out." });
    if (input.subImprintId && !(await tx.comicSubImprint.count({ where: { id: input.subImprintId, ownerId: run.ownerId } }))) throw new ApiError(422, "That imprint is not one of yours.");
    if (input.soapbox && input.soapbox.pictureId !== run.soapboxPictureId) await ownPicture(tx, viewer, input.soapbox.pictureId);
    await tx.comicRun.update({
      where: { id: runId },
      data: {
        houseStylePreset: input.preset,
        interior: json(interior),
        tradeDress: json(dress),
        subImprintId: input.subImprintId,
        ...(input.soapbox && { soapboxTitle: input.soapbox.title, soapboxBody: input.soapbox.body, soapboxSignature: input.soapbox.signature, soapboxPictureId: input.soapbox.pictureId }),
      },
    });
    return !!input.preset || !!input.dress || (input.subImprintId !== undefined && input.subImprintId !== run.subImprintId);
  });
  if (reprint) printLater({ runId });
  return { id: runId };
}
/** A font from the shop has to be the owner's. One that is in there already stays. */
async function checkFonts(ownerId: string, now: Interior, before: Interior) {
  const had = new Set(fontsOf(before));
  const asked = fontsOf(now).filter((f) => !had.has(f)).map(fontOf).filter((f) => f && f.price !== undefined);
  if (asked.length === 0) return;
  const owned = await ownedFonts(ownerId);
  const missing = asked.find((f) => !mayUse(f!, owned));
  if (missing) throw new ApiError(403, `${missing.name} is a font from the shop, and you do not have it yet.`);
}

export async function saveSplash(viewer: Viewer, issueId: string, input: z.output<typeof splashSchema>) {
  await db.$transaction(async (tx) => {
    await requireMyIssue(tx, viewer, issueId);
    const known = await tx.comicSplash.findUnique({ where: { issueId }, select: { pictureId: true } });
    if (known?.pictureId !== input.pictureId) await ownPicture(tx, viewer, input.pictureId);
    await tx.comicSplash.upsert({ where: { issueId }, create: { issueId, ...input }, update: input });
  });
  return { id: issueId };
}
export async function removeSplash(viewer: Viewer, issueId: string) {
  await requireMyIssue(db, viewer, issueId);
  await db.comicSplash.deleteMany({ where: { issueId } });
  return { id: issueId };
}
export async function saveRecap(viewer: Viewer, issueId: string, input: z.output<typeof recapSchema>) {
  await requireMyIssue(db, viewer, issueId);
  await db.comicRecap.upsert({ where: { issueId }, create: { issueId, ...input }, update: input });
  return { id: issueId };
}

export async function addPinUp(viewer: Viewer, issueId: string, input: z.output<typeof pinUpSchema>) {
  return db.$transaction(async (tx) => {
    await requireMyIssue(tx, viewer, issueId);
    await ownPicture(tx, viewer, input.pictureId);
    const { _count: count, _max } = await tx.comicPinUp.aggregate({ where: { issueId }, _count: true, _max: { position: true } });
    if (count >= COMICS.pinUps) throw new ApiError(409, `An issue has room for ${COMICS.pinUps} pin-ups.`);
    return tx.comicPinUp.create({ data: { issueId, ...input, position: (_max.position ?? -1) + 1 }, select: { id: true } });
  });
}
async function requireMyPin(viewer: Viewer, id: string) {
  const pin = await db.comicPinUp.findUnique({ where: { id } });
  if (!pin) throw new ApiError(404, "That pin-up is already gone.");
  await requireMyIssue(db, viewer, pin.issueId);
  return pin;
}
export async function updatePinUp(viewer: Viewer, id: string, input: z.output<typeof pinUpSchema>) {
  const pin = await requireMyPin(viewer, id);
  if (pin.pictureId !== input.pictureId) await ownPicture(db, viewer, input.pictureId);
  await db.comicPinUp.update({ where: { id }, data: input });
  return { id };
}
export async function removePinUp(viewer: Viewer, id: string) {
  await requireMyPin(viewer, id);
  await db.comicPinUp.delete({ where: { id } });
  return { id };
}

/** An ad somebody wrote. The ones for the next issue, the letters page and other comics are put together when a page is read. */
export async function addAd(viewer: Viewer, runId: string, input: z.output<typeof adSchema>) {
  const trusted = await trustedWithComics(db, viewer);
  const ad = await db.$transaction(async (tx) => {
    await requireMine(tx, viewer, runId);
    await ownPicture(tx, viewer, input.pictureId);
    const { _count: count, _max } = await tx.comicHouseAd.aggregate({ where: { runId }, _count: true, _max: { position: true } });
    if (count >= COMICS.ads) throw new ApiError(409, `A comic has room for ${COMICS.ads} ads of your own.`);
    return tx.comicHouseAd.create({ data: { runId, ...input, position: (_max.position ?? -1) + 1, moderationStatus: trusted ? "APPROVED" : "PENDING" }, select: { id: true, moderationStatus: true } });
  });
  if (!trusted) queueChanged();
  return ad;
}
async function requireMyAd(viewer: Viewer, id: string) {
  const ad = await db.comicHouseAd.findUnique({ where: { id } });
  if (!ad) throw new ApiError(404, "That ad is already gone.");
  await requireMine(db, viewer, ad.runId);
  return ad;
}
export async function updateAd(viewer: Viewer, id: string, input: z.output<typeof adSchema>) {
  const ad = await requireMyAd(viewer, id);
  if (ad.pictureId !== input.pictureId) await ownPicture(db, viewer, input.pictureId);
  // Only where it stands has changed, so nobody has to read it again.
  const same = ad.headline === input.headline && ad.body === input.body && ad.pictureId === input.pictureId;
  const moderationStatus = same ? ad.moderationStatus : (await trustedWithComics(db, viewer)) ? "APPROVED" : "PENDING";
  await db.comicHouseAd.update({ where: { id }, data: { ...input, moderationStatus, modComment: same ? undefined : null } });
  if (moderationStatus === "PENDING") queueChanged();
  return { id, moderationStatus };
}
export async function removeAd(viewer: Viewer, id: string) {
  await requireMyAd(viewer, id);
  await db.comicHouseAd.delete({ where: { id } });
  queueChanged();
  return { id };
}

/** Everybody gets their name in the book. */
export async function addCredit(viewer: Viewer, runId: string, input: z.output<typeof creditSchema>) {
  const credit = await db.$transaction(async (tx) => {
    await requireMine(tx, viewer, runId);
    const user = input.username ? await tx.user.findFirst({ where: { username: { equals: input.username, mode: "insensitive" } }, select: { id: true, username: true } }) : null;
    if (input.username && !user) throw new ApiError(422, `Nobody here is called ${input.username}. If they are not on the forum, use the other box.`, { username: "Nobody here has that name." });
    const { _count: count, _max } = await tx.comicCredit.aggregate({ where: { runId }, _count: true, _max: { position: true } });
    if (count >= 60) throw new ApiError(409, "Sixty credits is the most a page can hold.");
    if (user && (await tx.comicCredit.count({ where: { runId, userId: user.id, role: input.role } }))) throw new ApiError(409, `${user.username} has that credit already.`);
    return tx.comicCredit.create({ data: { runId, role: input.role, userId: user?.id, name: user ? null : input.name, position: (_max.position ?? -1) + 1 }, select: { id: true, role: true, name: true, user: { select: { username: true } } } });
  });
  printLater({ runId });
  return credit;
}
export async function removeCredit(viewer: Viewer, runId: string, id: string) {
  await requireMine(db, viewer, runId);
  const { count } = await db.comicCredit.deleteMany({ where: { id, runId } });
  if (count === 0) throw new ApiError(404, "That credit is already gone.");
  printLater({ runId });
  return { id };
}
export async function orderCredits(viewer: Viewer, runId: string, ids: string[]) {
  await db.$transaction(async (tx: Tx) => {
    await requireMine(tx, viewer, runId);
    for (const [position, id] of ids.entries()) await tx.comicCredit.updateMany({ where: { id, runId }, data: { position } });
  });
  printLater({ runId });
  return { ids };
}
