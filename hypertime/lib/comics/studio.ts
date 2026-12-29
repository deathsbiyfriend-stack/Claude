import { bareText } from "../bare-text";
import { calledBy } from "../cards/view";
import { db } from "../db";
import { ownedFonts } from "../font-shop";
import { FONTS, mayUse } from "../fonts";
import type { Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import { isMine } from "./access";
import { coverSelect as printSelect, FIRST_TEMPLATE, mayPutOnCover, showCover } from "./covers";
import { fromTemplate, readCover, type CoverDesign, type TemplateKey } from "./cover-design";
import { readDress, readInterior } from "./interior";
import { issueName, type CreditRole, type RunType } from "./kinds";
import { pictureSelect, showPicture } from "./pictures";
import { readPreset } from "./presets";
import { factsFor, factsRunSelect } from "./print";
import { readIssue } from "./read";

/** What the Cover Studio opens with: a cover of theirs, or a new one for something of theirs. */
export type Use = { as: "run" | "issue" | "trade"; id: string };
type Asked = { cover: string } | { run?: string; issue?: string; trade?: string; variant?: boolean };

const runSelect = { ...factsRunSelect, ownerId: true, subtitle: true, deletedAt: true } satisfies Prisma.ComicRunSelect;
const coverSelect = { id: true, ownerId: true, name: true, layout: true, layersJson: true, madeForId: true, art: { select: pictureSelect } } satisfies Prisma.ComicCoverSelect;

export async function coverStudio(viewer: Viewer, asked: Asked) {
  const start = "cover" in asked ? await openCover(viewer, asked.cover) : await newCover(viewer, asked);
  if (!start) return null;
  const { ownerId, runId, art } = start;
  const [runs, faces] = await Promise.all([
    db.comicRun.findMany({ where: { deletedAt: null, OR: [{ ownerId }, ...(runId ? [{ id: runId }] : [])] }, orderBy: { updatedAt: "desc" }, take: 40, select: runSelect }),
    db.character.findMany({ where: mayPutOnCover(ownerId, runId), orderBy: [{ isSystemNpc: "asc" }, { name: "asc" }], take: 150, select: { id: true, name: true, alias: true, portraitUrl: true } }),
  ]);
  const nobody: CoverDesign = { ...start.design, cast: { ...start.design.cast, ids: [] } };
  return {
    ...start,
    art: showPicture(art, viewer),
    /** What each comic of theirs puts on its covers by itself: its rating, imprint, price and credits. */
    comics: await Promise.all(runs.map(async (r) => ({ id: r.id, title: r.title, facts: await factsFor(nobody, r, null, start.id ?? "new") }))),
    plain: await factsFor(nobody, null, null, start.id ?? "new"),
    faces: faces.map((f) => ({ id: f.id, name: calledBy(f), href: f.portraitUrl! })),
  };
}
export type Studio = NonNullable<Awaited<ReturnType<typeof coverStudio>>>;

type Start = { id: string | null; ownerId: string; name: string; layout: TemplateKey; design: CoverDesign; runId: string | null; art: Prisma.ComicPictureGetPayload<{ select: typeof pictureSelect }> | null; use: Use | null; /** In words, what it is for. */ about: string | null; back: { href: string; label: string } };

async function openCover(viewer: Viewer, id: string): Promise<Start | null> {
  const cover = await db.comicCover.findUnique({ where: { id }, select: { ...coverSelect, runs: { select: { id: true, title: true } }, issues: { select: { issueNumber: true, run: { select: { id: true, title: true } } } }, variants: { select: { run: { select: { id: true, title: true } } } }, trades: { select: { id: true, title: true } }, madeFor: { select: { title: true } } } });
  if (!cover || !isMine(cover, viewer)) return null;
  const places = [...cover.runs.map((r) => r.title), ...cover.issues.map((i) => issueName(i.run.title, i.issueNumber)), ...cover.variants.map((v) => `the variants of ${v.run.title}`), ...cover.trades.map((t) => `the book ${t.title}`)];
  const home = cover.runs[0] ?? cover.issues[0]?.run ?? cover.variants[0]?.run;
  const book = cover.trades[0];
  return {
    id,
    ownerId: cover.ownerId,
    name: cover.name,
    layout: cover.layout as TemplateKey,
    design: readCover(cover.layersJson, cover.layout, cover.madeFor?.title ?? cover.name),
    runId: cover.madeForId,
    art: cover.art,
    use: null,
    about: places.length > 0 ? `It is on ${places.length > 3 ? `${places.slice(0, 2).join(", ")} and ${places.length - 2} more places` : places.join(" and ")}.` : null,
    back: home ? { href: `/comics/runs/${home.id}/edit`, label: home.title } : book ? { href: `/comics/trades/${book.id}`, label: book.title } : { href: "/me/shelf#covers", label: "Your Long Box" },
  };
}

async function newCover(viewer: Viewer, asked: Exclude<Asked, { cover: string }>): Promise<Start | null> {
  const none = { id: null, ownerId: viewer.id, art: null } as const;
  if (asked.trade) {
    const trade = await db.comicTradePaperback.findUnique({ where: { id: asked.trade }, select: { id: true, ownerId: true, title: true, subtitle: true, volumeNumber: true } });
    if (!trade || !isMine(trade, viewer)) return null;
    const design = fromTemplate("CONTEMPORARY", { title: trade.title });
    design.book = true;
    design.logo.subtitle = trade.subtitle?.slice(0, 70) ?? "";
    design.dress.number = String(trade.volumeNumber);
    return { ...none, name: trade.title.slice(0, 60), layout: "CONTEMPORARY", design, runId: null, use: { as: "trade", id: trade.id }, about: `For the book ${trade.title}.`, back: { href: `/comics/trades/${trade.id}`, label: trade.title } };
  }
  const issue = asked.issue ? await db.comicIssue.findUnique({ where: { id: asked.issue }, select: { id: true, issueNumber: true, title: true, runId: true } }) : null;
  if (asked.issue && !issue) return null;
  const runId = issue?.runId ?? asked.run;
  if (!runId) return { ...none, name: "New cover", layout: "SILVER", design: fromTemplate("SILVER", { title: "" }), runId: null, use: null, about: null, back: { href: "/me/shelf#covers", label: "Your Long Box" } };
  const run = await db.comicRun.findUnique({ where: { id: runId }, select: { id: true, ownerId: true, title: true, subtitle: true, type: true, deletedAt: true, cover: { select: { ...coverSelect } } } });
  if (!run || run.deletedAt || !isMine(run, viewer)) return null;
  // Every issue starts out looking like the comic it belongs to.
  const like = run.cover && run.cover.ownerId === run.ownerId ? run.cover : null;
  const layout = (like?.layout as TemplateKey | undefined) ?? FIRST_TEMPLATE[run.type as RunType];
  const design = like ? readCover(like.layersJson, like.layout, run.title) : fromTemplate(layout, { title: run.title });
  design.book = false;
  if (!like) design.logo.subtitle = run.subtitle?.slice(0, 70) ?? "";
  if (issue) {
    design.dress.number = String(issue.issueNumber);
    design.logo.subtitle = issue.title?.slice(0, 70) ?? design.logo.subtitle;
    if (issue.issueNumber > 1 && /1st|first/i.test(design.teaser.text)) design.teaser = { ...design.teaser, kind: "none", text: "" };
  }
  const name = `${issue ? issueName(run.title, issue.issueNumber) : run.title}${asked.variant ? " variant" : " cover"}`;
  return {
    ...none,
    ownerId: run.ownerId,
    name: name.length > 60 ? `${name.slice(0, 57).trim()}...` : name,
    layout,
    design,
    runId,
    art: like?.art && like.art.moderationStatus !== "DENIED" ? like.art : null,
    use: asked.variant ? null : issue ? { as: "issue", id: issue.id } : { as: "run", id: run.id },
    about: asked.variant ? `Another cover for ${run.title}.` : `For ${issue ? issueName(run.title, issue.issueNumber) : run.title}.`,
    back: { href: asked.variant ? `/comics/runs/${run.id}/edit#variants` : `/comics/runs/${run.id}/edit`, label: run.title },
  };
}

/** What the Interior Studio opens with: the settings of the comic, and one of its issues to look at while they change. */
export async function interiorStudio(viewer: Viewer, runId: string, issueId: string | null) {
  const run = await db.comicRun.findUnique({
    where: { id: runId },
    select: {
      ...factsRunSelect, ownerId: true, deletedAt: true, status: true, interior: true, houseStylePreset: true, subImprintId: true, soapboxTitle: true, soapboxBody: true, soapboxSignature: true,
      soapboxPicture: { select: pictureSelect },
      cover: { select: coverSelect },
      credits: { orderBy: { position: "asc" }, select: { id: true, role: true, name: true, user: { select: { username: true } } } },
      issues: { orderBy: { issueNumber: "asc" }, select: { id: true, issueNumber: true, title: true } },
      houseAds: { orderBy: { position: "asc" }, select: { id: true, headline: true, body: true, placement: true, moderationStatus: true, modComment: true, picture: { select: pictureSelect } } },
    },
  });
  if (!run || run.deletedAt || !isMine(run, viewer)) return null;
  const interior = readInterior(run.interior);
  const at = run.issues.find((i) => i.id === issueId) ?? run.issues[0] ?? null;
  const [presets, owned, imprints, others, issue] = await Promise.all([
    db.comicInteriorPreset.findMany({ orderBy: { order: "asc" } }),
    ownedFonts(run.ownerId),
    db.comicSubImprint.findMany({ where: { ownerId: run.ownerId }, orderBy: { name: "asc" }, select: { id: true, name: true, logo: { select: pictureSelect } } }),
    db.comicRun.findMany({ where: { id: { in: interior.ads.others } }, select: { id: true, title: true, cover: { select: printSelect } } }),
    at ? issueStudio(at.id, viewer) : null,
  ]);
  const cover = run.cover ? readCover(run.cover.layersJson, run.cover.layout, run.title) : fromTemplate("SILVER", { title: run.title });
  return {
    id: run.id,
    title: run.title,
    preset: run.houseStylePreset,
    interior,
    dress: readDress(run.tradeDress),
    subImprintId: run.subImprintId,
    soapbox: { title: run.soapboxTitle ?? "", body: run.soapboxBody ?? "", signature: run.soapboxSignature ?? "", picture: showPicture(run.soapboxPicture, viewer) },
    credits: run.credits.map((c) => ({ ...c, role: c.role as CreditRole })),
    ads: run.houseAds.map(({ picture, ...a }) => ({ ...a, placement: a.placement as "MID" | "END" | "BACK", picture: showPicture(picture, viewer) })),
    presets: presets.map(readPreset),
    fonts: FONTS.filter((f) => mayUse(f, owned)).map((f) => f.key),
    imprints: imprints.map(({ logo, ...i }) => ({ ...i, logo: logo?.moderationStatus === "APPROVED" ? { href: logo.file, width: logo.width, height: logo.height } : null })),
    // In the order they were picked in.
    others: interior.ads.others.flatMap((id) => others.filter((o) => o.id === id)).map((o) => ({ id: o.id, title: o.title, cover: showCover(o.cover, viewer) })),
    cover: { id: run.cover?.id ?? null, design: cover, facts: await factsFor(cover, run, run.cover?.art && run.cover.art.moderationStatus !== "DENIED" ? run.cover.art : null, run.id) },
    issues: run.issues,
    issue,
  };
}
async function issueStudio(id: string, viewer: Viewer) {
  const [reading, row] = await Promise.all([
    readIssue(id, viewer, true),
    db.comicIssue.findUniqueOrThrow({
      where: { id },
      select: {
        id: true, issueNumber: true, panelGrid: true, pageShape: true, leaveOut: true,
        splash: { select: { caption: true, style: true, focusX: true, focusY: true, picture: { select: pictureSelect } } },
        recap: { select: { overrideBody: true, isDisabled: true } },
        pinUps: { orderBy: { position: "asc" }, select: { id: true, caption: true, artistCredit: true, pinUpType: true, picture: { select: pictureSelect } } },
        thread: { select: { posts: { where: { moderationStatus: "APPROVED", content: { not: "" } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 500, select: { id: true, content: true, isOpening: true, author: { select: { username: true } }, character: { select: { name: true, alias: true } } } } } },
      },
    }),
  ]);
  return {
    id,
    number: row.issueNumber,
    reading: reading === "adult" ? null : reading,
    grid: row.panelGrid,
    shape: row.pageShape,
    splash: row.splash && { ...row.splash, picture: showPicture(row.splash.picture, viewer) },
    recap: { text: row.recap?.overrideBody ?? "", off: row.recap?.isDisabled ?? false },
    pinUps: row.pinUps.map((p) => ({ ...p, pinUpType: p.pinUpType as "SOLO" | "TEAM" | "VARIANT", picture: showPicture(p.picture, viewer)! })),
    posts: row.thread.posts.map((p) => ({ id: p.id, by: p.character ? calledBy(p.character) : (p.author?.username ?? "Somebody"), words: bareText(p.content).slice(0, 140), opening: p.isOpening, out: row.leaveOut.includes(p.id) })),
  };
}
export type InteriorDesk = NonNullable<Awaited<ReturnType<typeof interiorStudio>>>;
