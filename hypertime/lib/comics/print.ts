import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "../db";
import { readImage, removeImage, storeImage } from "../uploads";
import { COVER, readCover, type CoverDesign } from "./cover-design";
import { coverSvg, drawCover, lettersFor, type CoverFacts } from "./cover-draw";
import { readDress } from "./interior";
import { ROLE_KEYS, ROLES, type CreditRole } from "./kinds";
import type { LetterFont, Letters, PrintFont } from "./letters";

/** Turns a cover design into one finished picture, so that every page can show it as quickly as any other picture. */

const art = (file: string) => path.join(process.cwd(), "public", "art", file);
const kept = new Map<PrintFont, Promise<LetterFont>>();
export async function loadLetters(keys: PrintFont[]): Promise<Letters> {
  const load = (key: PrintFont) => {
    if (!kept.has(key)) kept.set(key, readFile(art(`letters/${key}.json`), "utf8").then((t) => JSON.parse(t) as LetterFont));
    return kept.get(key)!;
  };
  return Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await load(k)])));
}

/** "Written by A and B · Art by C" */
export function creditLine(credits: { role: string; name: string | null; user: { username: string } | null }[]) {
  const by = (role: CreditRole) => credits.filter((c) => c.role === role).map((c) => c.user?.username ?? c.name ?? "").filter(Boolean);
  const list = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} others` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);
  const parts = ROLE_KEYS.flatMap((role) => (by(role).length > 0 ? [`${ROLES[role].line} ${list(by(role))}`] : []));
  // As many as fit on two lines. The rest are on the credits page.
  return parts.reduce((line, part, i) => (i === 0 ? part : i < 3 && `${line} · ${part}`.length <= 76 ? `${line} · ${part}` : line), "");
}

export const factsRunSelect = {
  id: true,
  title: true,
  type: true,
  codeRating: true,
  tradeDress: true,
  subImprint: { select: { name: true, logo: { select: { file: true, width: true, height: true, moderationStatus: true } } } },
  credits: { orderBy: { position: "asc" }, select: { role: true, name: true, user: { select: { username: true } } } },
} as const;
type FactsRun = { id: string; title: string; type: string; codeRating: CoverFacts["rating"]; tradeDress: unknown; subImprint: { name: string; logo: { file: string; width: number; height: number; moderationStatus: string } | null } | null; credits: Parameters<typeof creditLine>[0] };

/** What a cover says that is not part of its design. `href` stays a path here; the printer swaps in the pictures themselves. */
export async function factsFor(design: CoverDesign, run: FactsRun | null, picture: { file: string; width: number; height: number } | null, seed: string): Promise<CoverFacts> {
  const ids = design.cast.ids;
  const faces = ids.length > 0 ? await db.character.findMany({ where: { id: { in: ids }, approved: true }, select: { id: true, portraitUrl: true } }) : [];
  const logo = run?.subImprint?.logo;
  return {
    art: picture && { href: picture.file, width: picture.width, height: picture.height },
    faces: ids.flatMap((id) => faces.find((f) => f.id === id && f.portraitUrl) ?? []).map((f) => ({ id: f.id, href: f.portraitUrl! })),
    rating: run?.codeRating ?? null,
    annual: run?.type === "ANNUAL" && !design.book,
    imprint: run?.subImprint ? { name: run.subImprint.name, logo: logo && logo.moderationStatus === "APPROVED" ? { href: logo.file, width: logo.width, height: logo.height } : null } : null,
    dress: readDress(run?.tradeDress),
    credits: run ? creditLine(run.credits) : "",
    seed: run?.id ?? seed,
  };
}

const LOCAL = /^\/art\/[\w/-]+\.(?:webp|png|jpe?g)$/;
/** The picture itself, in a format the printer reads, and no bigger than it will be printed. */
async function inline(href: string, width: number): Promise<string> {
  const bytes = LOCAL.test(href) ? await readFile(art(href.slice(5))).catch(() => null) : await readImage(href.replace("/api/files/", ""));
  if (!bytes) return "";
  const image = sharp(bytes).resize({ width, withoutEnlargement: true });
  const { hasAlpha } = await sharp(bytes).metadata();
  return hasAlpha ? `data:image/png;base64,${(await image.png().toBuffer()).toString("base64")}` : `data:image/jpeg;base64,${(await image.jpeg({ quality: 92 }).toBuffer()).toString("base64")}`;
}

// One at a time: a print takes up to a second, and nobody should notice that somebody else is printing.
let press: Promise<unknown> = Promise.resolve();
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const next = press.then(work, work);
  press = next.catch(() => undefined);
  return next;
};

/** Counts up whenever the drawing itself changes, so that old prints are made again. */
const EDITION = 1;
export async function drawPrint(design: CoverDesign, facts: CoverFacts): Promise<Buffer> {
  const [letters, main, logo, faces] = await Promise.all([
    loadLetters(lettersFor(design)),
    facts.art ? inline(facts.art.href, 1500) : "",
    facts.imprint?.logo ? inline(facts.imprint.logo.href, 420) : "",
    Promise.all(facts.faces.map(async (f) => ({ id: f.id, href: await inline(f.href, 340) }))),
  ]);
  const svg = coverSvg(
    drawCover(design, { ...facts, art: facts.art && main ? { ...facts.art, href: main } : null, faces, imprint: facts.imprint && { ...facts.imprint, logo: facts.imprint.logo && logo ? { ...facts.imprint.logo, href: logo } : null } }, letters),
    ` width="${COVER.width}" height="${COVER.height}"`,
  );
  return sharp(Buffer.from(svg), { limitInputPixels: 40_000_000 }).flatten({ background: "#000000" }).png({ compressionLevel: 1 }).toBuffer();
}

/** Prints a cover, unless nothing that shows on it has changed since the last time. */
export const printCover = (coverId: string) =>
  inTurn(async () => {
    const cover = await db.comicCover.findUnique({ where: { id: coverId }, include: { madeFor: { select: factsRunSelect }, art: { select: { file: true, width: true, height: true } } } });
    if (!cover) return null;
    const design = readCover(cover.layersJson, cover.layout, cover.madeFor?.title ?? cover.name);
    const facts = await factsFor(design, cover.madeFor, cover.art, cover.id);
    const key = createHash("sha256").update(JSON.stringify([EDITION, design, facts])).digest("hex").slice(0, 32);
    if (key === cover.printKey && cover.print) return cover.print;
    const png = await drawPrint(design, facts);
    const stored = await storeImage(new File([new Uint8Array(png)], "cover.png"), "print");
    const { count } = await db.comicCover.updateMany({ where: { id: coverId }, data: { print: stored.url, printKey: key, blur: stored.blur, updatedAt: cover.updatedAt } });
    // It was deleted while it was in the press.
    if (count === 0) await removeImage(stored.url);
    else if (cover.print) await removeImage(cover.print);
    return stored.url;
  });

/** The first print of something new. Its maker is about to look at it, so it gets a moment to come off the press. */
export const firstPrint = (coverId: string) => Promise.race([printCover(coverId).catch((e) => console.error("The press:", e)), new Promise((done) => setTimeout(done, 2500))]);

/** Prints every cover of a run again, after something on all of them changed: the rating, the price, the imprint or the credits. */
export async function printAgain(where: { runId: string } | { imprintId: string }) {
  const covers = await db.comicCover.findMany({ where: { madeFor: "runId" in where ? { id: where.runId } : { subImprintId: where.imprintId } }, select: { id: true } });
  for (const c of covers) await printCover(c.id);
}
/** The same, without anybody having to wait for it. */
const running = new Set<Promise<unknown>>();
export function printLater(where: Parameters<typeof printAgain>[0]) {
  const job = printAgain(where)
    .catch((e) => console.error("The press:", e))
    .finally(() => running.delete(job));
  running.add(job);
}
/** For a script that is about to let go of the database. */
export const pressIdle = () => Promise.all(running);
