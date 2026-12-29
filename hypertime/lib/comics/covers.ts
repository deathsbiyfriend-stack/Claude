import type { z } from "zod";
import { ApiError } from "../api";
import { db, type Tx } from "../db";
import { isMod, type Viewer } from "../roles";
import { removeImage } from "../uploads";
import type { Prisma } from "../../generated/prisma/client";
import { requireMine, requireMyIssue } from "./access";
import { fromTemplate, type CoverDesign, type TemplateKey } from "./cover-design";
import { finishOf, mayPrint, plainFinish, type FinishKey } from "./finishes";
import { COMICS, LIVE, type RunType, type VariantType } from "./kinds";
import { ownPicture } from "./pictures";
import { printCover } from "./print";
import type { coverInput, newCoverSchema, variantSchema } from "./schemas";

/** The covers somebody designs, and where they are used. */
export type CoverView = { id: string; name: string; src: string | null; blur: string | null; /** Its art still waits for a moderator, or was sent back. Only its owner sees it. */ waiting: boolean };
export const coverSelect = { id: true, name: true, print: true, blur: true, ownerId: true, art: { select: { moderationStatus: true } } } satisfies Prisma.ComicCoverSelect;
export type CoverRow = Prisma.ComicCoverGetPayload<{ select: typeof coverSelect }>;

/** The printed cover, if this reader may see what is on it. Without one, pages draw a plain cover from the title. */
export function showCover(cover: CoverRow | null | undefined, viewer: Pick<Viewer, "id" | "role"> | null): CoverView | null {
  if (!cover) return null;
  const waiting = !!cover.art && cover.art.moderationStatus !== "APPROVED";
  if (waiting && viewer?.id !== cover.ownerId && !isMod(viewer)) return null;
  return { id: cover.id, name: cover.name, src: cover.print, blur: cover.blur, waiting };
}
/** A cover for trying a finish on: their own newest, or else the newest on the rack. */
export async function coverForShow(viewer: Viewer | null) {
  const own = viewer && (await db.comicCover.findFirst({ where: { ownerId: viewer.id, print: { not: null } }, orderBy: { updatedAt: "desc" }, select: { ...coverSelect, name: true } }));
  const cover = own ?? (await db.comicCover.findFirst({ where: { ...openCover, runs: { some: { deletedAt: null, status: { in: [...LIVE] }, codeRating: { not: "ADULTS_ONLY" } } } }, orderBy: { updatedAt: "desc" }, select: { ...coverSelect, name: true } }));
  return cover && { cover: showCover(cover, viewer), title: cover.name };
}
/** For a where-clause: covers that everybody can see. */
export const openCover = { print: { not: null }, OR: [{ artId: null }, { art: { moderationStatus: "APPROVED" } }] } satisfies Prisma.ComicCoverWhereInput;

/** Which template suits which kind of comic, for the cover every new run starts with. */
export const FIRST_TEMPLATE: Record<RunType, TemplateKey> = { SOLO: "SILVER", TEAM_BOOK: "ENSEMBLE", ARC: "BRONZE", LIMITED_SERIES: "CONTEMPORARY", ONGOING_SERIES: "MODERN", ONE_SHOT: "INDIE", ANNUAL: "GOLDEN", EVENT: "EVENT" };

/** Nobody puts faces on a cover that have nothing to do with it: their own characters, the forum's, and whoever is in a comic of theirs. */
export const mayPutOnCover = (userId: string, runId: string | null): Prisma.CharacterWhereInput => ({ approved: true, portraitUrl: { not: null }, OR: [{ userId }, { isSystemNpc: true }, { posts: { some: { moderationStatus: "APPROVED", thread: { comicIssue: { run: { OR: [{ ownerId: userId }, ...(runId ? [{ id: runId }] : [])] } } } } } }] });
async function checkFaces(tx: Tx | typeof db, viewer: Viewer, ids: string[], runId: string | null) {
  if (ids.length === 0) return;
  const ok = await tx.character.count({ where: { id: { in: ids }, ...mayPutOnCover(viewer.id, runId) } });
  if (ok < new Set(ids).size) throw new ApiError(422, "One of these faces is not in a comic of yours. You can use your own characters, and everybody who appears in your comics.");
}

const columns = (input: z.output<typeof coverInput>) => ({ name: input.name, layout: input.layout, layersJson: input.design as unknown as Prisma.InputJsonValue, accentColor: input.design.logo.fill, secondaryColor: input.design.backdrop.to, artId: input.artId, madeForId: input.runId });

async function requireCover(tx: Tx | typeof db, viewer: Viewer, id: string) {
  const cover = await tx.comicCover.findUnique({ where: { id } });
  if (!cover || (cover.ownerId !== viewer.id && viewer.role !== "ADMIN")) throw new ApiError(404, "That cover is not one of yours.");
  return cover;
}

/** Hangs a cover on a run, an issue or a trade paperback. */
async function hang(tx: Tx, viewer: Viewer, coverId: string, use: { as: "run" | "issue" | "trade"; id: string }) {
  if (use.as === "run") {
    await requireMine(tx, viewer, use.id);
    await tx.comicRun.update({ where: { id: use.id }, data: { coverId } });
  } else if (use.as === "issue") {
    await requireMyIssue(tx, viewer, use.id);
    await tx.comicIssue.update({ where: { id: use.id }, data: { coverId } });
  } else {
    const trade = await tx.comicTradePaperback.findUnique({ where: { id: use.id } });
    if (!trade || (trade.ownerId !== viewer.id && viewer.role !== "ADMIN")) throw new ApiError(404, "That trade paperback is not one of yours.");
    await tx.comicTradePaperback.update({ where: { id: use.id }, data: { coverId } });
  }
}

export async function createCover(viewer: Viewer, input: z.output<typeof newCoverSchema>) {
  const id = await db.$transaction(async (tx) => {
    if ((await tx.comicCover.count({ where: { ownerId: viewer.id } })) >= COMICS.covers) throw new ApiError(409, `You have ${COMICS.covers} covers already. Delete one you no longer use.`);
    if (input.runId) await requireMine(tx, viewer, input.runId);
    await ownPicture(tx, viewer, input.artId);
    await checkFaces(tx, viewer, input.design.cast.ids, input.runId);
    const cover = await tx.comicCover.create({ data: { ownerId: viewer.id, ...columns(input) }, select: { id: true } });
    if (input.use) await hang(tx, viewer, cover.id, input.use);
    return cover.id;
  });
  return { id, print: await printCover(id) };
}

export async function updateCover(viewer: Viewer, id: string, input: z.output<typeof coverInput>) {
  await db.$transaction(async (tx) => {
    const cover = await requireCover(tx, viewer, id);
    if (input.runId && input.runId !== cover.madeForId) await requireMine(tx, viewer, input.runId);
    if (input.artId !== cover.artId) await ownPicture(tx, viewer, input.artId);
    await checkFaces(tx, viewer, input.design.cast.ids, input.runId);
    await tx.comicCover.update({ where: { id }, data: columns(input) });
  });
  return { id, print: await printCover(id) };
}

const usedIn = { _count: { select: { runs: true, issues: true, variants: true, trades: true, wins: true } } } as const;
/** A cover that hangs somewhere stays. So does one that won: it is on the wall of its month. */
export async function deleteCover(viewer: Viewer, id: string) {
  const cover = await requireCover(db, viewer, id);
  const { _count: n } = await db.comicCover.findUniqueOrThrow({ where: { id }, select: usedIn });
  if (n.wins > 0) throw new ApiError(409, "This was a Cover of the Month, so it stays.");
  const places = [n.runs && "a comic", n.issues && "an issue", n.variants && "the variants", n.trades && "a trade paperback"].filter(Boolean);
  if (places.length > 0) throw new ApiError(409, `This cover is still used for ${places.join(" and ")}. Give that another cover first.`);
  await db.comicCover.delete({ where: { id } });
  if (cover.print) await removeImage(cover.print);
  return { id };
}

/** The first cover of a new run: its title on a template that suits it, ready before anybody opened the studio. */
export async function firstCover(tx: Tx, run: { id: string; ownerId: string; title: string; type: RunType; subtitle: string | null }, template?: TemplateKey) {
  const layout = template ?? FIRST_TEMPLATE[run.type];
  const design: CoverDesign = fromTemplate(layout, { title: run.title });
  design.logo.subtitle = run.subtitle?.slice(0, 70) ?? "";
  const cover = await tx.comicCover.create({ data: { ownerId: run.ownerId, ...columns({ name: run.title.slice(0, 60), layout, design, artId: null, runId: run.id }) }, select: { id: true } });
  await tx.comicRun.update({ where: { id: run.id }, data: { coverId: cover.id } });
  return cover.id;
}

export async function addVariant(viewer: Viewer, runId: string, input: z.output<typeof variantSchema>) {
  await requireMine(db, viewer, runId);
  await requireCover(db, viewer, input.coverId);
  if ((await db.comicVariant.count({ where: { runId } })) >= COMICS.variants) throw new ApiError(409, `A comic can have ${COMICS.variants} variants.`);
  const finish = await checkFinish(viewer.id, input.type, input.finish);
  const last = await db.comicVariant.aggregate({ where: { runId }, _max: { position: true } });
  const variant = await db.comicVariant.create({ data: { runId, type: input.type, label: input.label, coverId: input.coverId, finish, position: (last._max.position ?? -1) + 1 }, select: { id: true } });
  return { id: variant.id };
}
async function checkFinish(userId: string, type: VariantType, key: FinishKey | null) {
  if (type !== "FOIL" && type !== "HOLO") return null;
  const finish = finishOf(key ?? plainFinish(type));
  if (!finish || finish.for !== type) throw new ApiError(422, type === "FOIL" ? "Choose a foil for this cover." : "Choose a hologram for this cover.");
  if (finish.price !== undefined && !mayPrint(finish, new Set((await db.inventory.findMany({ where: { userId, item: { cosmeticType: "COMIC" } }, select: { item: { select: { sku: true } } } })).map((i) => i.item.sku)))) throw new ApiError(403, `${finish.name} comes from the shop, and you do not have it yet.`);
  return finish.key;
}
export async function removeVariant(viewer: Viewer, runId: string, variantId: string) {
  await requireMine(db, viewer, runId);
  const { count } = await db.comicVariant.deleteMany({ where: { id: variantId, runId } });
  if (count === 0) throw new ApiError(404, "That variant is already gone.");
  return { id: variantId };
}
