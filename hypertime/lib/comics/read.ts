import { bareText } from "../bare-text";
import { listBoards } from "../boards";
import { directory, placeTag } from "../atlas/directory";
import { db } from "../db";
import { calledBy } from "../cards/view";
import { readDesign } from "../cards/design";
import { isMod, type Viewer } from "../roles";
import type { Prisma } from "../../generated/prisma/client";
import { accessSelect, isAdult, isMine, onShelf, readable, seeRun } from "./access";
import type { Scene, Speaker } from "./compose";
import { coverSelect, showCover, type CoverView } from "./covers";
import { finishOf } from "./finishes";
import { mayAdapt } from "./issues";
import { readDress, readInterior, type Dress, type Interior } from "./interior";
import { crossovers, genresOf, IN_PRINT, inPrint, isLive, monthOf, ROLE_KEYS, type CreditRole, type RunStatus, type RunType, type Rating, type VariantType } from "./kinds";
import { parsePost } from "./lettering";
import { printedLetters, type LetterView } from "./letters-page";
import { bookmark, leftOff, type Reading } from "./orders";
import { pictureSelect, showPicture, type PictureView } from "./pictures";
import { inTheRunning, lettersInTheRunning } from "./prizes";
import type { Bible, TradeExtras } from "./schemas";
import { restoreBy } from "./runs";

/** Everything the pages of the comic rack show. */
export const PAGE = 24;

const rackSelect = {
  id: true, title: true, subtitle: true, series: true, type: true, status: true, codeRating: true, blurb: true, tags: true, faction: true, wordCount: true, issueCount: true, canonizedAt: true, newestAt: true, completedAt: true, startedAt: true,
  owner: { select: { id: true, username: true } },
  subImprint: { select: { name: true } },
  cover: { select: coverSelect },
  // What the front of the rack looks like when the comic itself has no cover that others may see.
  issues: { orderBy: { issueNumber: "desc" }, take: 1, select: { id: true, issueNumber: true, title: true } },
  _count: { select: { subscriptions: true } },
} satisfies Prisma.ComicRunSelect;
type RackRow = Prisma.ComicRunGetPayload<{ select: typeof rackSelect }>;
export type RackRun = {
  id: string; title: string; subtitle: string | null; series: string | null; type: RunType; status: RunStatus; rating: Rating; blurb: string; genres: string[]; faction: string | null; words: number; issues: number;
  canonizedAt: Date | null; newestAt: Date | null; completedAt: Date | null; startedAt: Date | null; owner: { id: string; username: string }; imprint: string | null; cover: CoverView | null; latest: { id: string; issueNumber: number; title: string | null } | null; pulls: number; pulling: boolean; /** Its newest issue came out this week. */ fresh: boolean;
};
const WEEK = 7 * 86_400_000;
async function toRack(rows: RackRow[], viewer: Viewer | null): Promise<RackRun[]> {
  const mine = viewer && rows.length > 0 ? new Set((await db.comicSubscription.findMany({ where: { userId: viewer.id, runId: { in: rows.map((r) => r.id) } }, select: { runId: true } })).map((s) => s.runId)) : null;
  return rows.map(({ tags, codeRating, wordCount, issueCount, subImprint, cover, issues, _count, ...r }) => ({ ...r, rating: codeRating, words: wordCount, issues: issueCount, genres: genresOf(tags), imprint: subImprint?.name ?? null, cover: showCover(cover, viewer), latest: issues[0] ?? null, pulls: _count.subscriptions, pulling: mine?.has(r.id) ?? false, fresh: !!r.newestAt && Date.now() - +r.newestAt < WEEK }));
}

export const SORTS = { newest: "Newest issue", arrived: "Just arrived", popular: "Most pulled", longest: "Longest", title: "A to Z" } as const;
export type Sort = keyof typeof SORTS;
const ORDER: Record<Sort, Prisma.ComicRunOrderByWithRelationInput[]> = {
  newest: [{ newestAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
  arrived: [{ canonizedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
  popular: [{ subscriptions: { _count: "desc" } }, { newestAt: { sort: "desc", nulls: "last" } }, { id: "desc" }],
  longest: [{ wordCount: "desc" }, { id: "desc" }],
  title: [{ title: "asc" }, { id: "asc" }],
};
export type RackFilters = { status?: RunStatus; type?: RunType; rating?: Rating; faction?: string; genre?: string; series?: string; q?: string; sort?: Sort; page?: number };
export async function listRuns(viewer: Viewer | null, f: RackFilters = {}, back = false) {
  const adult = await isAdult(viewer);
  const said = (q: string): Prisma.ComicRunWhereInput[] => [{ title: { contains: q, mode: "insensitive" } }, { subtitle: { contains: q, mode: "insensitive" } }, { series: { contains: q, mode: "insensitive" } }, { owner: { username: { contains: q, mode: "insensitive" } } }];
  const shelf = onShelf(true);
  const where: Prisma.ComicRunWhereInput = {
    ...shelf,
    status: back ? { in: ["COMPLETED", "CANCELLED"] } : f.status && isLive(f.status) ? f.status : shelf.status,
    type: f.type,
    codeRating: f.rating,
    faction: f.faction,
    series: f.series ? { equals: f.series, mode: "insensitive" } : undefined,
    tags: f.genre ? { has: f.genre } : undefined,
    OR: f.q ? said(f.q) : undefined,
  };
  const open: Prisma.ComicRunWhereInput = adult ? where : { AND: [where, { codeRating: { not: "ADULTS_ONLY" } }] };
  const page = Math.max(1, f.page ?? 1);
  const [rows, total, held] = await Promise.all([
    db.comicRun.findMany({ where: open, orderBy: ORDER[f.sort ?? "newest"], skip: (page - 1) * PAGE, take: PAGE, select: rackSelect }),
    db.comicRun.count({ where: open }),
    adult ? 0 : db.comicRun.count({ where: { AND: [where, { codeRating: "ADULTS_ONLY" }] } }),
  ]);
  return { runs: await toRack(rows, viewer), total, pages: Math.max(1, Math.ceil(total / PAGE)), page, /** How many are only for adults, and not in the list. */ held };
}
export const someRuns = async (viewer: Viewer | null, where: Prisma.ComicRunWhereInput, take: number, sort: Sort = "newest") => toRack(await db.comicRun.findMany({ where: { AND: [onShelf(await isAdult(viewer)), where] }, orderBy: ORDER[sort], take, select: rackSelect }), viewer);

/** What stands at the front of the rack: the newsstand, giant-size annuals, official reading orders and the cover of last month. */
export async function frontOfRack(viewer: Viewer | null) {
  const [picks, annuals, orders, cover] = await Promise.all([
    newsstand(viewer),
    someRuns(viewer, { type: { in: ["ANNUAL", "EVENT"] } }, 4),
    listOrders(viewer, { official: true, take: 3 }),
    lastWinner("COVER", viewer),
  ]);
  return { picks: picks.picks, annuals, orders: orders.orders, cover };
}
export async function newsstand(viewer: Viewer | null, month = monthOf()) {
  const rows = await db.comicPick.findMany({ where: { month, run: onShelf(await isAdult(viewer)) }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, blurb: true, pickedBy: { select: { username: true } }, run: { select: rackSelect } } });
  const runs = await toRack(rows.map((r) => r.run), viewer);
  return { month, picks: rows.map((r, i) => ({ id: r.id, blurb: r.blurb, by: r.pickedBy?.username ?? null, run: runs[i] })) };
}
export type Pick = Awaited<ReturnType<typeof newsstand>>["picks"][number];

export async function lastWinner(kind: "COVER" | "LETTER", viewer: Viewer | null) {
  const [w] = await winners(kind, viewer, 1);
  return w ?? null;
}
export async function winners(kind: "COVER" | "LETTER", viewer: Viewer | null, take = 24) {
  const rows = await db.comicWinner.findMany({ where: { kind }, orderBy: { month: "desc" }, take, select: { id: true, month: true, title: true, username: true, runId: true, votes: true, cover: { select: coverSelect }, letter: { select: { body: true, status: true, reportedAt: true } } } });
  const adult = await isAdult(viewer);
  const open = new Set((await db.comicRun.findMany({ where: { id: { in: rows.flatMap((r) => r.runId ?? []) }, ...onShelf(adult) }, select: { id: true } })).map((r) => r.id));
  return rows.map(({ cover, letter, runId, ...w }) => {
    const out = !!runId && open.has(runId);
    return { ...w, runId: out ? runId : null, cover: out ? showCover(cover, viewer) : null, letter: out && letter?.status === "PUBLISHED" && !letter.reportedAt ? letter.body : null };
  });
}
export type Winner = Awaited<ReturnType<typeof winners>>[number];

const imprintSelect = { id: true, name: true, logo: { select: pictureSelect } } satisfies Prisma.ComicSubImprintSelect;
const variantsOf = { orderBy: { position: "asc" }, select: { id: true, type: true, label: true, finish: true, cover: { select: { ...coverSelect, owner: { select: { username: true } } } } } } satisfies Prisma.ComicRun$variantsArgs;
const castWhere = { approved: true } satisfies Prisma.CharacterWhereInput;

/** Everybody who speaks in these threads, the busiest first. */
async function castOf(threadIds: string[]) {
  if (threadIds.length === 0) return [];
  const spoken = await db.post.groupBy({ by: ["characterId"], where: { threadId: { in: threadIds }, moderationStatus: "APPROVED", characterId: { not: null }, character: castWhere }, _count: true, orderBy: { _count: { characterId: "desc" } } });
  const people = await db.character.findMany({ where: { id: { in: spoken.map((s) => s.characterId!) } }, select: { id: true, name: true, alias: true, portraitUrl: true, firstAppearance: { select: { issue: { select: { id: true, runId: true, issueNumber: true } } } } } });
  return spoken.flatMap((s) => people.find((p) => p.id === s.characterId) ?? []).map((p) => ({ id: p.id, name: calledBy(p), portraitUrl: p.portraitUrl, first: p.firstAppearance?.issue ?? null }));
}

/** The page of one comic. "adult" when this reader has to say that they are 18 first. */
export async function getRun(id: string, viewer: Viewer | null) {
  const run = await db.comicRun.findUnique({
    where: { id },
    select: {
      ...rackSelect, ownerId: true, deletedAt: true, submittedAt: true, modComment: true, locationRegionId: true, publisherImprint: true, houseStylePreset: true, tradeDress: true, interior: true, soapboxTitle: true, soapboxBody: true, soapboxSignature: true, coverId: true,
      soapboxPicture: { select: pictureSelect },
      subImprint: { select: imprintSelect },
      credits: { orderBy: { position: "asc" }, select: { id: true, role: true, name: true, userId: true, user: { select: { username: true, avatarUrl: true } } } },
      variants: variantsOf,
      issues: { orderBy: { issueNumber: "asc" }, select: { id: true, issueNumber: true, title: true, wordCount: true, publishedAt: true, nextIssueTeaser: true, cover: { select: coverSelect }, thread: { select: { id: true, title: true, category: true, posts: { where: { isOpening: true, moderationStatus: "APPROVED" }, take: 1, select: { id: true } } } } } },
    },
  });
  const see = await seeRun(run && { ...run, codeRating: run.codeRating, credits: run.credits }, viewer);
  if (!run || !see) return null;
  if (see === "adult") return { gate: true as const, id, title: run.title };
  const [rack] = await toRack([{ ...run, issues: run.issues.slice(-1).map((i) => ({ id: i.id, issueNumber: i.issueNumber, title: i.title })) }], viewer);
  const issues = run.issues.filter((i) => i.thread.posts.length > 0);
  const threads = issues.map((i) => i.thread.id);
  const issueIds = issues.map((i) => i.id);
  const adult = await isAdult(viewer);
  const [faction, cast, letters, orders, trades, others, bosses, event, mark, awards] = await Promise.all([
    run.faction ? db.faction.findUnique({ where: { slug: run.faction }, select: { slug: true, name: true, color: true } }) : null,
    castOf(threads),
    printedLetters(id, 30),
    db.comicReadingOrder.findMany({ where: { entries: { some: { issueId: { in: issueIds } } } }, orderBy: [{ isOfficial: "desc" }, { votes: { _count: "desc" } }], take: 6, select: { id: true, title: true, isOfficial: true, _count: { select: { entries: true } } } }),
    db.comicTradePaperback.findMany({ where: { entries: { some: { issueId: { in: issueIds } } } }, take: 6, select: { id: true, title: true, volumeNumber: true } }),
    db.comicRun.findMany({ where: { ...onShelf(adult), OR: [{ id: { in: crossovers(run.tags) } }, { tags: { has: `crossover:${id}` } }] }, take: 12, select: { id: true, title: true } }),
    bossesIn(threads),
    db.timelineEvent.findFirst({ where: { runId: id, moderationStatus: "APPROVED" }, select: { id: true } }),
    viewer ? bookmark(viewer, { runId: id }) : null,
    db.comicWinner.findMany({ where: { runId: id }, orderBy: { month: "desc" }, select: { kind: true, month: true, title: true } }),
  ]);
  const mine = isMine(run, viewer);
  const left = leftOff(run.issues.map((i) => i.id), mark);
  return {
    gate: false as const,
    ...rack,
    status: run.status,
    faction,
    /** Where it is set, on the Atlas. */
    setting: placeTag(await directory(), run.locationRegionId),
    imprint: run.subImprint && { id: run.subImprint.id, name: run.subImprint.name, logo: showPicture(run.subImprint.logo, viewer) },
    publisher: run.publisherImprint,
    dress: readDress(run.tradeDress),
    credits: run.credits,
    /** Only for whoever owns it, and for the editors. */
    comment: mine || isMod(viewer) ? run.modComment : null,
    issues: issues.map(({ cover, thread, wordCount, ...i }) => ({ ...i, words: wordCount, cover: showCover(cover, viewer), thread: { id: thread.id, title: thread.title }, bosses: bosses.filter((b) => b.threadId === thread.id), read: mark?.read.includes(i.id) ?? false })),
    hidden: run.issues.length - issues.length,
    variants: run.variants.flatMap(({ cover, ...v }) => {
      const shown = showCover(cover, viewer);
      return shown ? [{ ...v, by: cover.owner.username, finish: finishOf(v.finish)?.key ?? null, cover: shown }] : [];
    }),
    soapbox: run.soapboxBody ? { title: run.soapboxTitle, body: run.soapboxBody, signature: run.soapboxSignature, picture: showPicture(run.soapboxPicture, viewer) } : null,
    cast,
    letters,
    orders: orders.map(({ _count, ...o }) => ({ ...o, issues: _count.entries })),
    trades,
    crossovers: others,
    eventId: event?.id ?? null,
    awards,
    goOn: run.issues.find((i) => i.id === left?.issueId)?.issueNumber ?? null,
    deletedAt: run.deletedAt,
    can: { edit: mine && !run.deletedAt, own: run.owner.id === viewer?.id, moderate: isMod(viewer), write: !!viewer && inPrint(run.status) && run.owner.id !== viewer.id, report: !!viewer && isLive(run.status) && run.owner.id !== viewer.id && !run.credits.some((c) => c.userId === viewer.id) },
  };
}
export type RunView = Extract<NonNullable<Awaited<ReturnType<typeof getRun>>>, { gate: false }>;
export type IssueRow = RunView["issues"][number];

/** Boss fights that ended in these threads. Nothing about the fight changes: the comic only points at it. */
async function bossesIn(threadIds: string[]) {
  if (threadIds.length === 0) return [];
  const fights = await db.bossFight.findMany({ where: { settledAt: { not: null }, outcome: { in: ["HEROES", "NEMESIS", "RETREAT", "DRAW"] }, encounter: { threadId: { in: threadIds } } }, orderBy: { settledAt: "asc" }, select: { id: true, outcome: true, nemesisName: true, nemesisId: true, encounter: { select: { threadId: true } } } });
  return fights.map(({ encounter, outcome, ...f }) => ({ ...f, outcome: outcome!, threadId: encounter.threadId }));
}

// ---- Reading

export type ReaderIssue = { id: string; runId: string; runTitle: string; number: number; title: string | null; cover: CoverView | null; words: number; note: string | null };
export type ReaderHead = { kind: "run" | "order" | "trade" | "issue"; id: string; title: string; about: string | null; back: string; issues: ReaderIssue[]; mark: { issueId: string | null; place: number; read: string[] } | null; saveTo: string | null };
const readerIssue = { id: true, issueNumber: true, title: true, wordCount: true, runId: true, cover: { select: coverSelect }, run: { select: { title: true, cover: { select: coverSelect } } } } satisfies Prisma.ComicIssueSelect;
const toReader = (i: Prisma.ComicIssueGetPayload<{ select: typeof readerIssue }>, viewer: Viewer | null, note: string | null = null): ReaderIssue => ({ id: i.id, runId: i.runId, runTitle: i.run.title, number: i.issueNumber, title: i.title, cover: showCover(i.cover, viewer) ?? showCover(i.run.cover, viewer), words: i.wordCount, note });

/** What there is to read, in order, and where this reader was. */
export async function readerHead(at: Reading, viewer: Viewer | null): Promise<ReaderHead | "adult" | null> {
  const mark = viewer ? await bookmark(viewer, at) : null;
  if ("runId" in at) {
    const run = await db.comicRun.findUnique({ where: { id: at.runId }, select: { ...accessSelect, subtitle: true, issues: { where: readable, orderBy: { issueNumber: "asc" }, select: readerIssue } } });
    const see = await seeRun(run, viewer);
    if (!run || !see) return null;
    if (see === "adult") return "adult";
    return { kind: "run", id: run.id, title: run.title, about: run.subtitle, back: `/comics/runs/${run.id}`, issues: run.issues.map((i) => toReader(i, viewer)), mark, saveTo: viewer && `/api/comics/runs/${run.id}/progress` };
  }
  const issue: Prisma.ComicIssueWhereInput = { ...readable, run: onShelf(await isAdult(viewer)) };
  if ("orderId" in at) {
    const order = await db.comicReadingOrder.findUnique({ where: { id: at.orderId }, select: { id: true, title: true, curator: { select: { username: true } }, entries: { where: { issue }, orderBy: { position: "asc" }, select: { note: true, issue: { select: readerIssue } } } } });
    return order && { kind: "order", id: order.id, title: order.title, about: `Put in order by ${order.curator.username}`, back: `/comics/reading-orders/${order.id}`, issues: order.entries.map((e) => toReader(e.issue, viewer, e.note)), mark, saveTo: viewer && `/api/comics/reading-orders/${order.id}/progress` };
  }
  const trade = await db.comicTradePaperback.findUnique({ where: { id: at.tradeId }, select: { id: true, title: true, subtitle: true, entries: { where: { issue }, orderBy: { position: "asc" }, select: { issue: { select: readerIssue } } } } });
  return trade && { kind: "trade", id: trade.id, title: trade.title, about: trade.subtitle, back: `/comics/trades/${trade.id}`, issues: trade.entries.map((e) => toReader(e.issue, viewer)), mark, saveTo: viewer && `/api/comics/trades/${trade.id}/progress` };
}

export type AdView = { key: string; kind: "next" | "subscribe" | "letters" | "event" | "others" | "custom"; headline: string; body: string | null; href: string | null; covers: { id: string; title: string; cover: CoverView | null }[]; picture: PictureView | null; waiting?: boolean };
export type PinView = { id: string; caption: string | null; credit: string | null; type: string; picture: PictureView };
export type IssueReading = {
  id: string; runId: string; runTitle: string; runSubtitle: string | null; type: RunType; status: RunStatus; rating: Rating; number: number; title: string | null; publisher: string; imprint: string | null; words: number; publishedAt: Date | null; owner: string;
  interior: Interior; dress: Dress; grid: Interior["page"]["grid"] | null; shape: Interior["page"]["shape"] | null;
  cover: CoverView | null; accent: string | null;
  splash: { picture: PictureView; caption: string | null; style: "FULL_BLEED" | "FRAMED" | "SPLIT"; focusX: number; focusY: number } | null;
  recap: { text: string; own: boolean } | null;
  credits: { role: CreditRole; names: { name: string; username: string | null }[] }[];
  scenes: Scene[];
  /** The board it happens on, for the panels where nobody is speaking. */
  place: { name: string; art: string } | null;
  ads: { mid: AdView[]; end: AdView[]; back: AdView[] };
  pinUps: PinView[];
  previous: { number: number; cover: CoverView | null } | null;
  next: { number: number; title: string | null; cover: CoverView | null } | null;
  teaser: string | null;
  letters: LetterView[];
  soapbox: { title: string | null; body: string; signature: string | null; picture: PictureView | null } | null;
  threadId: string;
  bosses: { id: string; outcome: string; nemesisName: string }[];
};

/** One whole issue, ready to be laid out. The reader and the Interior Studio both start from this. */
export async function readIssue(issueId: string, viewer: Viewer | null, /** With everything that could be in it: every ad, every post, and the recap that writes itself. */ studio = false): Promise<IssueReading | "adult" | null> {
  const issue = await db.comicIssue.findUnique({
    where: { id: issueId },
    include: {
      cover: { select: coverSelect },
      splash: { include: { picture: { select: pictureSelect } } },
      recap: true,
      pinUps: { orderBy: { position: "asc" }, include: { picture: { select: pictureSelect } } },
      thread: { select: { id: true, category: true, posts: { where: { moderationStatus: "APPROVED" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, content: true, isOpening: true, characterId: true, characterGone: true } } } },
      run: { include: { credits: { orderBy: { position: "asc" }, include: { user: { select: { username: true } } } }, owner: { select: { username: true } }, cover: { select: { ...coverSelect, accentColor: true } }, subImprint: { select: { name: true } }, soapboxPicture: { select: pictureSelect }, houseAds: { orderBy: { position: "asc" }, include: { picture: { select: pictureSelect } } }, issues: { where: readable, orderBy: { issueNumber: "asc" }, select: { id: true, issueNumber: true, title: true, nextIssueTeaser: true, publishedAt: true, cover: { select: coverSelect } } } } },
    },
  });
  if (!issue) return null;
  const { run, thread } = issue;
  const see = await seeRun(run, viewer);
  if (!see || !thread.posts.some((p) => p.isOpening)) return null;
  if (see === "adult") return "adult";
  const interior = readInterior(run.interior);
  const posts = thread.posts.filter((p) => studio || !issue.leaveOut.includes(p.id));
  const [speakers, boards, letters, bosses, ads] = await Promise.all([speakersOf([...new Set(posts.flatMap((p) => p.characterId ?? []))]), listBoards(), inPrint(run.status) ? printedLetters(run.id, 200) : [], bossesIn([thread.id]), autoAds(run, issue.issueNumber, studio ? { ...interior, ads: { ...interior.ads, on: true, next: true, subscribe: true, letters: true, event: true } } : interior, viewer)]);
  const board = boards.find((b) => b.slug === thread.category);
  const i = run.issues.findIndex((x) => x.id === issue.id);
  const before = i > 0 ? run.issues[i - 1] : null;
  const next = i >= 0 ? (run.issues[i + 1] ?? null) : null;
  const custom = run.houseAds.flatMap((ad): [string, AdView][] => {
    const privileged = isMine(run, viewer) || isMod(viewer);
    if (ad.moderationStatus !== "APPROVED" && !privileged) return [];
    return [[ad.placement, { key: ad.id, kind: "custom", headline: ad.headline, body: ad.body, href: null, covers: [], picture: showPicture(ad.picture, viewer), waiting: ad.moderationStatus !== "APPROVED" }]];
  });
  const own = (where: string) => custom.filter(([at]) => at === where).map(([, ad]) => ad);
  const splash = issue.splash && showPicture(issue.splash.picture, viewer);
  // Letters about this issue come first, and the ones about nothing in particular go into the newest.
  const aboutThis = letters.filter((l) => l.issue?.id === issue.id || (!l.issue && !next)).slice(0, 6);
  return {
    id: issue.id, runId: run.id, runTitle: run.title, runSubtitle: run.subtitle, type: run.type, status: run.status, rating: run.codeRating, number: issue.issueNumber, title: issue.title, publisher: run.publisherImprint, imprint: run.subImprint?.name ?? null, words: issue.wordCount, publishedAt: issue.publishedAt, owner: run.owner.username,
    interior, dress: readDress(run.tradeDress), grid: issue.panelGrid, shape: issue.pageShape,
    cover: showCover(issue.cover, viewer) ?? showCover(run.cover, viewer),
    accent: run.cover?.accentColor ?? null,
    splash: issue.splash && splash ? { picture: splash, caption: issue.splash.caption, style: issue.splash.style, focusX: issue.splash.focusX, focusY: issue.splash.focusY } : null,
    recap: studio ? recapOf(null, before, run.blurb, i) : issue.recap?.isDisabled ? null : recapOf(issue.recap?.overrideBody ?? null, before, run.blurb, i),
    credits: ROLE_KEYS.flatMap((role) => {
      const names = run.credits.filter((c) => c.role === role).map((c) => ({ name: c.user?.username ?? c.name ?? "", username: c.user?.username ?? null }));
      return names.length > 0 ? [{ role, names }] : [];
    }),
    scenes: posts.flatMap((p): Scene[] => {
      const paragraphs = parsePost(p.content);
      if (paragraphs.length === 0) return [];
      return [{ id: p.id, speaker: p.characterId ? (speakers.get(p.characterId) ?? null) : null, paragraphs }];
    }),
    place: board ? { name: board.name, art: board.art } : null,
    ads: { mid: [...ads.mid, ...own("MID")], end: [...ads.end, ...own("END")], back: [...own("BACK"), ...ads.back] },
    pinUps: issue.pinUps.flatMap((p) => {
      const picture = showPicture(p.picture, viewer);
      return picture ? [{ id: p.id, caption: p.caption, credit: p.artistCredit, type: p.pinUpType, picture }] : [];
    }),
    previous: before && { number: before.issueNumber, cover: showCover(before.cover, viewer) },
    next: next && { number: next.issueNumber, title: next.title, cover: showCover(next.cover, viewer) },
    teaser: issue.nextIssueTeaser,
    letters: aboutThis,
    soapbox: run.soapboxBody ? { title: run.soapboxTitle, body: run.soapboxBody, signature: run.soapboxSignature, picture: showPicture(run.soapboxPicture, viewer) } : null,
    threadId: thread.id,
    bosses: bosses.map(({ id, outcome, nemesisName }) => ({ id, outcome, nemesisName })),
  };
}

/** "Previously": what its owner wrote, or how the last issue ended, or else what the comic is about. A first issue has nothing before it. */
function recapOf(own: string | null, before: { nextIssueTeaser: string | null; issueNumber: number; title: string | null } | null, blurb: string, index: number) {
  if (own) return { text: own, own: true };
  if (index <= 0 || !before) return null;
  const last = `Issue #${before.issueNumber}${before.title ? `, "${before.title}",` : ""} left us here${before.nextIssueTeaser ? `: ${bareText(before.nextIssueTeaser)}` : "."}`;
  return { text: `${bareText(blurb)}\n\n${last}`, own: false };
}

async function speakersOf(ids: string[]): Promise<Map<string, Speaker>> {
  if (ids.length === 0) return new Map();
  const rows = await db.character.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, alias: true, portraitUrl: true, pictures: { where: { moderationStatus: "APPROVED" }, orderBy: { createdAt: "asc" }, take: 4, select: { file: true } }, looks: { where: { use: "MAIN" }, take: 1, select: { design: true } }, memberships: { orderBy: { place: "asc" }, take: 1, select: { faction: { select: { color: true } } } } } });
  return new Map(rows.map((c) => [c.id, { id: c.id, name: calledBy(c), pictures: [c.portraitUrl, ...c.pictures.map((p) => p.file)].filter((p): p is string => !!p), color: c.looks[0] ? readDesign(c.looks[0].design).accent : (c.memberships[0]?.faction.color ?? null) }]));
}

/** The ads that write themselves. */
async function autoAds(run: { id: string; title: string; type: RunType; status: RunStatus; cover: Prisma.ComicCoverGetPayload<{ select: typeof coverSelect }> | null; issues: { id: string; issueNumber: number; title: string | null; nextIssueTeaser: string | null; cover: Prisma.ComicCoverGetPayload<{ select: typeof coverSelect }> | null }[] }, number: number, interior: Interior, viewer: Viewer | null) {
  const out: { mid: AdView[]; end: AdView[]; back: AdView[] } = { mid: [], end: [], back: [] };
  const a = interior.ads;
  if (!a.on) return out;
  const adult = await isAdult(viewer);
  const [others, event] = await Promise.all([
    a.others.length >= 1 ? db.comicRun.findMany({ where: { id: { in: a.others }, ...onShelf(adult) }, select: { id: true, title: true, cover: { select: coverSelect } } }) : [],
    a.event ? db.comicRun.findFirst({ where: { ...onShelf(adult), status: { in: [...IN_PRINT] }, type: "EVENT", id: { not: run.id } }, orderBy: { newestAt: "desc" }, select: { id: true, title: true, subtitle: true, cover: { select: coverSelect } } }) : null,
  ]);
  const href = (id: string) => `/comics/runs/${id}`;
  if (others.length > 0) out.mid.push({ key: "others", kind: "others", headline: "Also on the rack", body: `If you like ${run.title}, start here.`, href: others.length === 1 ? href(others[0].id) : null, covers: others.map((o) => ({ id: o.id, title: o.title, cover: showCover(o.cover, viewer) })), picture: null });
  if (event) out.end.push({ key: "event", kind: "event", headline: event.title, body: event.subtitle ?? "Everybody is in it, and things will not be the same.", href: href(event.id), covers: [{ id: event.id, title: event.title, cover: showCover(event.cover, viewer) }], picture: null });
  const next = run.issues.find((i) => i.issueNumber > number);
  if (a.next && next) out.end.push({ key: "next", kind: "next", headline: `Next: ${run.title} #${next.issueNumber}`, body: next.title, href: null, covers: next.cover ? [{ id: next.id, title: `#${next.issueNumber}`, cover: showCover(next.cover, viewer) }] : [], picture: null });
  if (a.subscribe && !next && run.type !== "ONE_SHOT" && (run.status === "CANON" || run.status === "ONGOING")) out.end.push({ key: "subscribe", kind: "subscribe", headline: "Never miss an issue!", body: `Put ${run.title} on your pull list. The next issue comes to you, on the forum and on Discord.`, href: href(run.id), covers: run.cover ? [{ id: run.id, title: run.title, cover: showCover(run.cover, viewer) }] : [], picture: null });
  if (a.letters && inPrint(run.status)) out.back.push({ key: "letters", kind: "letters", headline: "What did you think?", body: "Write to the letters page. The best letter of the month wins 50 coins, and a badge to go with them.", href: `${href(run.id)}#letters`, covers: [], picture: null });
  return out;
}

// ---- Reading orders and books

const orderRow = { id: true, title: true, description: true, isOfficial: true, createdAt: true, updatedAt: true, curator: { select: { id: true, username: true } }, votes: { select: { userId: true, helpful: true } } } satisfies Prisma.ComicReadingOrderSelect;
export async function listOrders(viewer: Viewer | null, { official, take = 60, mine }: { official?: boolean; take?: number; mine?: string } = {}) {
  const issue: Prisma.ComicIssueWhereInput = { ...readable, run: onShelf(await isAdult(viewer)) };
  const rows = await db.comicReadingOrder.findMany({ where: { isOfficial: official, curatorId: mine, ...(mine ? {} : { entries: { some: { issue } } }) }, take: 200, orderBy: { updatedAt: "desc" }, select: { ...orderRow, _count: { select: { entries: { where: { issue } } } }, entries: { where: { issue }, orderBy: { position: "asc" }, take: 4, select: { issue: { select: readerIssue } } } } });
  const marks = viewer ? await db.comicReadingProgress.findMany({ where: { userId: viewer.id, orderId: { in: rows.map((r) => r.id) } }, select: { orderId: true, read: true } }) : [];
  const orders = rows
    .map(({ votes, entries, _count, ...o }) => ({ ...o, up: votes.filter((v) => v.helpful).length, down: votes.filter((v) => !v.helpful).length, issues: _count.entries, covers: entries.map((e) => toReader(e.issue, viewer)), read: marks.find((m) => m.orderId === o.id)?.read.length ?? 0 }))
    // Official ones first, then by what readers say about them.
    .sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial) || b.up - b.down - (a.up - a.down) || b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, take);
  return { orders };
}
export type OrderRow = Awaited<ReturnType<typeof listOrders>>["orders"][number];
export async function getOrder(id: string, viewer: Viewer | null) {
  const order = await db.comicReadingOrder.findUnique({ where: { id }, select: { ...orderRow, entries: { orderBy: { position: "asc" }, select: { id: true, note: true, issue: { select: { ...readerIssue, publishedAt: true, thread: { select: { posts: { where: { isOpening: true, moderationStatus: "APPROVED" }, take: 1, select: { id: true } } } }, run: { select: { ...readerIssue.run.select, status: true, deletedAt: true, codeRating: true } } } } } } } });
  if (!order) return null;
  const adult = await isAdult(viewer);
  const { votes, entries, ...rest } = order;
  const open = entries.filter((e) => e.issue.thread.posts.length > 0 && !e.issue.run.deletedAt && isLive(e.issue.run.status) && (adult || e.issue.run.codeRating !== "ADULTS_ONLY"));
  const mark = viewer ? await bookmark(viewer, { orderId: id }) : null;
  const mine = viewer?.id === order.curator.id;
  return { ...rest, up: votes.filter((v) => v.helpful).length, down: votes.filter((v) => !v.helpful).length, vote: votes.find((v) => v.userId === viewer?.id)?.helpful ?? null, entries: open.map((e) => ({ ...toReader(e.issue, viewer, e.note), entryId: e.id, read: mark?.read.includes(e.issue.id) ?? false })), missing: entries.length - open.length, mark, can: { edit: mine || viewer?.role === "ADMIN", moderate: isMod(viewer), vote: !!viewer && !mine } };
}
export type OrderView = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

const EXTRAS: TradeExtras = { pinUps: true, soapbox: true, covers: true };
export async function listTrades(viewer: Viewer | null, { mine, take = 60 }: { mine?: string; take?: number } = {}) {
  const issue: Prisma.ComicIssueWhereInput = { ...readable, run: onShelf(await isAdult(viewer)) };
  const rows = await db.comicTradePaperback.findMany({ where: mine ? { ownerId: mine } : { entries: { some: { issue } } }, orderBy: { createdAt: "desc" }, take, select: { id: true, title: true, subtitle: true, spineText: true, volumeNumber: true, createdAt: true, owner: { select: { id: true, username: true } }, cover: { select: { ...coverSelect, accentColor: true, secondaryColor: true } }, _count: { select: { entries: { where: { issue } } } } } });
  return rows.map(({ cover, _count, ...t }) => ({ ...t, issues: _count.entries, cover: showCover(cover, viewer), spine: { accent: cover?.accentColor ?? "#d3202a", second: cover?.secondaryColor ?? "#14213d" } }));
}
export type TradeRow = Awaited<ReturnType<typeof listTrades>>[number];
export async function getTrade(id: string, viewer: Viewer | null) {
  const trade = await db.comicTradePaperback.findUnique({ where: { id }, select: { id: true, title: true, subtitle: true, spineText: true, backBlurb: true, volumeNumber: true, extras: true, createdAt: true, coverId: true, owner: { select: { id: true, username: true } }, cover: { select: { ...coverSelect, accentColor: true, secondaryColor: true } }, entries: { orderBy: { position: "asc" }, select: { id: true, issue: { select: { ...readerIssue, thread: { select: { posts: { where: { isOpening: true, moderationStatus: "APPROVED" }, take: 1, select: { id: true } } } }, run: { select: { ...readerIssue.run.select, status: true, deletedAt: true, codeRating: true } } } } } } } });
  if (!trade) return null;
  const adult = await isAdult(viewer);
  const open = trade.entries.filter((e) => e.issue.thread.posts.length > 0 && !e.issue.run.deletedAt && isLive(e.issue.run.status) && (adult || e.issue.run.codeRating !== "ADULTS_ONLY"));
  const mine = !!viewer && (viewer.id === trade.owner.id || viewer.role === "ADMIN");
  if (open.length === 0 && !mine && !isMod(viewer)) return null;
  const mark = viewer ? await bookmark(viewer, { tradeId: id }) : null;
  const { cover, entries, extras, ...rest } = trade;
  return { ...rest, extras: { ...EXTRAS, ...((extras as Partial<TradeExtras> | null) ?? {}) }, cover: showCover(cover, viewer), spine: { accent: cover?.accentColor ?? "#d3202a", second: cover?.secondaryColor ?? "#14213d" }, entries: open.map((e) => ({ entryId: e.id, ...toReader(e.issue, viewer), read: mark?.read.includes(e.issue.id) ?? false })), missing: entries.length - open.length, words: open.reduce((n, e) => n + e.issue.wordCount, 0), mark, can: { edit: mine, moderate: isMod(viewer) } };
}
export type TradeView = NonNullable<Awaited<ReturnType<typeof getTrade>>>;

// ---- The registry

export async function firstAppearances(viewer: Viewer | null, { q, sort = "newest", page = 1 }: { q?: string; sort?: "newest" | "oldest" | "name"; page?: number } = {}) {
  const where: Prisma.ComicFirstAppearanceWhereInput = { character: { approved: true, ...(q && { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { alias: { contains: q, mode: "insensitive" as const } }] }) }, issue: { ...readable, run: onShelf(await isAdult(viewer)) } };
  const [rows, total] = await Promise.all([
    db.comicFirstAppearance.findMany({ where, orderBy: sort === "name" ? [{ character: { name: "asc" } }] : [{ registeredAt: sort === "oldest" ? "asc" : "desc" }, { id: "asc" }], skip: (page - 1) * PAGE, take: PAGE, select: { id: true, registeredAt: true, character: { select: { id: true, name: true, alias: true, portraitUrl: true, isNpc: true, user: { select: { username: true } } } }, issue: { select: readerIssue } } }),
    db.comicFirstAppearance.count({ where }),
  ]);
  return { rows: rows.map(({ issue, character, ...r }) => ({ ...r, character: { ...character, called: calledBy(character) }, issue: toReader(issue, viewer) })), total, pages: Math.max(1, Math.ceil(total / PAGE)), page };
}
/** For the little badge on a card, and the line on a character's page. */
export async function firstAppearance(characterId: string, viewer: Viewer | null) {
  const row = await db.comicFirstAppearance.findFirst({ where: { characterId, issue: { ...readable, run: onShelf(await isAdult(viewer)) } }, select: { issue: { select: readerIssue } } });
  return row && toReader(row.issue, viewer);
}
export async function noPrizes(viewer: Viewer | null, page = 1) {
  const run = onShelf(await isAdult(viewer));
  const where = { status: "VERIFIED", run } satisfies Prisma.ComicNoPrizeWhereInput;
  const select = { id: true, description: true, explanation: true, status: true, modComment: true, awardedAt: true, createdAt: true, reporter: { select: { username: true, avatarUrl: true } }, run: { select: { id: true, title: true } }, issue: { select: { id: true, issueNumber: true } } } satisfies Prisma.ComicNoPrizeSelect;
  const [rows, total, best, mine] = await Promise.all([
    db.comicNoPrize.findMany({ where, orderBy: { awardedAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE, select }),
    db.comicNoPrize.count({ where }),
    db.comicNoPrize.groupBy({ by: ["reporterId"], where: { status: "VERIFIED" }, _count: true, orderBy: { _count: { reporterId: "desc" } }, take: 5 }),
    viewer ? db.comicNoPrize.findMany({ where: { reporterId: viewer.id }, orderBy: { createdAt: "desc" }, take: 20, select }) : [],
  ]);
  const people = await db.user.findMany({ where: { id: { in: best.map((b) => b.reporterId) } }, select: { id: true, username: true, avatarUrl: true } });
  const sent = viewer ? await db.comicNoPrize.count({ where: { reporterId: viewer.id, createdAt: { gte: new Date(`${monthOf()}-01T00:00:00Z`) } } }) : 0;
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE)), page, best: best.flatMap((b) => { const p = people.find((x) => x.id === b.reporterId); return p ? [{ ...p, count: b._count }] : []; }), mine, sent };
}
export type NoPrizeRow = Awaited<ReturnType<typeof noPrizes>>["rows"][number];

// ---- A player's own

/** The Long Box: what somebody made, what they pull, and what they are in the middle of. */
export async function longBox(viewer: Viewer) {
  const [runs, credited, deleted, pulls, trades, orders, covers, imprints, letters, reading] = await Promise.all([
    db.comicRun.findMany({ where: { ownerId: viewer.id, deletedAt: null }, orderBy: { updatedAt: "desc" }, select: { ...rackSelect, modComment: true, _count: { select: { subscriptions: true, letters: { where: { status: "SUBMITTED" } } } } } }),
    db.comicRun.findMany({ where: { deletedAt: null, ownerId: { not: viewer.id }, credits: { some: { userId: viewer.id } } }, orderBy: { updatedAt: "desc" }, take: 24, select: rackSelect }),
    db.comicRun.findMany({ where: { ownerId: viewer.id, deletedAt: { not: null } }, orderBy: { deletedAt: "desc" }, select: { id: true, title: true, deletedAt: true } }),
    pullList(viewer),
    listTrades(viewer, { mine: viewer.id }),
    listOrders(viewer, { mine: viewer.id }),
    myCovers(viewer),
    db.comicSubImprint.findMany({ where: { ownerId: viewer.id }, orderBy: { createdAt: "asc" }, select: { ...imprintSelect, _count: { select: { runs: true } } } }),
    db.comicLetter.count({ where: { authorId: viewer.id } }),
    keepReading(viewer, 6),
  ]);
  const mine = await toRack(runs, viewer);
  return { runs: mine.map((r, i) => ({ ...r, comment: runs[i].modComment, waiting: runs[i]._count.letters })), credited: await toRack(credited, viewer), deleted: deleted.map((d) => ({ id: d.id, title: d.title, until: restoreBy(d.deletedAt!) })).filter((d) => d.until > new Date()), pulls, trades, orders: orders.orders, covers, imprints: imprints.map(({ logo, _count, ...i }) => ({ ...i, logo: showPicture(logo, viewer), runs: _count.runs })), letters, reading };
}
export type LongBox = Awaited<ReturnType<typeof longBox>>;
export async function pullList(viewer: Viewer) {
  const rows = await db.comicSubscription.findMany({ where: { userId: viewer.id, run: onShelf(await isAdult(viewer)) }, orderBy: [{ run: { newestAt: { sort: "desc", nulls: "last" } } }], select: { run: { select: { ...rackSelect, issues: { where: readable, orderBy: { issueNumber: "desc" }, take: 3, select: { id: true, issueNumber: true, title: true, publishedAt: true } }, progress: { where: { userId: viewer.id }, select: { read: true, issueId: true } } } } } });
  const runs = await toRack(rows.map((r) => r.run), viewer);
  return rows.map(({ run }, i) => ({ ...runs[i], newest: run.issues.map((x) => ({ ...x, read: run.progress[0]?.read.includes(x.id) ?? false })) }));
}
export type PullRow = Awaited<ReturnType<typeof pullList>>[number];
export async function myCovers(viewer: Viewer) {
  const rows = await db.comicCover.findMany({ where: { ownerId: viewer.id }, orderBy: { updatedAt: "desc" }, select: { ...coverSelect, layersJson: true, madeFor: { select: { id: true, title: true } }, _count: { select: { runs: true, issues: true, variants: true, trades: true, wins: true } } } });
  return rows.map(({ _count: n, madeFor, layersJson, ...c }) => ({ ...showCover(c, viewer)!, book: (layersJson as { book?: boolean } | null)?.book === true, madeFor, used: n.runs + n.issues + n.variants + n.trades + n.wins }));
}
export type MyCover = Awaited<ReturnType<typeof myCovers>>[number];

/** Where they stopped, newest first, for "Continue reading". */
export async function keepReading(viewer: Viewer, take: number) {
  const adult = await isAdult(viewer);
  const rows = await db.comicReadingProgress.findMany({ where: { userId: viewer.id }, orderBy: { updatedAt: "desc" }, take: 40, select: { place: true, issueId: true, read: true, runId: true, orderId: true, tradeId: true, run: { select: { title: true, _count: { select: { issues: true } } } }, order: { select: { title: true, _count: { select: { entries: true } } } }, trade: { select: { title: true, _count: { select: { entries: true } } } } } });
  const issues = await db.comicIssue.findMany({ where: { id: { in: rows.map((r) => r.issueId) }, ...readable, run: onShelf(adult) }, select: readerIssue });
  return rows
    .flatMap((r) => {
      const issue = issues.find((i) => i.id === r.issueId);
      const of = r.run?._count.issues ?? r.order?._count.entries ?? r.trade?._count.entries ?? 0;
      if (!issue || r.read.length >= of) return [];
      const href = r.runId ? `/comics/runs/${r.runId}/read` : r.orderId ? `/comics/reading-orders/${r.orderId}/read` : `/comics/trades/${r.tradeId}/read`;
      return [{ href, title: r.run?.title ?? r.order?.title ?? r.trade?.title ?? "", issue: toReader(issue, viewer), place: r.place, read: r.read.length, of }];
    })
    .slice(0, take);
}

/** What the editor of a run needs on top of the run itself. */
export async function runForEditor(id: string, viewer: Viewer) {
  const run = await db.comicRun.findUnique({ where: { id }, include: { credits: { orderBy: { position: "asc" }, include: { user: { select: { username: true } } } }, issues: { orderBy: { issueNumber: "asc" }, include: { cover: { select: coverSelect }, thread: { select: { id: true, title: true } } } }, variants: variantsOf, cover: { select: coverSelect } } });
  if (!run || !isMine(run, viewer) || run.deletedAt) return null;
  const others = await db.comicRun.findMany({ where: { id: { in: crossovers(run.tags) } }, select: { id: true, title: true } });
  return {
    id: run.id, title: run.title, subtitle: run.subtitle, series: run.series, type: run.type as RunType, status: run.status as RunStatus, codeRating: run.codeRating as Rating, blurb: run.blurb, faction: run.faction, genres: genresOf(run.tags), crossovers: others, subImprintId: run.subImprintId, locationRegionId: run.locationRegionId, comment: run.modComment, coverId: run.coverId, words: run.wordCount, ownerId: run.ownerId,
    bible: { premise: "", cast: "", plans: "", ...((run.seriesBible as Partial<Bible> | null) ?? {}) },
    cover: showCover(run.cover, viewer),
    credits: run.credits.map((c) => ({ id: c.id, role: c.role as CreditRole, name: c.name, user: c.user })),
    issues: run.issues.map((i) => ({ id: i.id, issueNumber: i.issueNumber, title: i.title, teaser: i.nextIssueTeaser, words: i.wordCount, coverId: i.coverId, cover: showCover(i.cover, viewer), thread: i.thread })),
    variants: run.variants.map(({ cover, ...v }) => ({ ...v, type: v.type as VariantType, cover: showCover(cover, viewer)! })),
  };
}
export type RunEdit = NonNullable<Awaited<ReturnType<typeof runForEditor>>>;
/** The notes of whoever makes a comic, for the people who make it with them. */
export async function bibleOf(id: string, viewer: Viewer | null): Promise<Bible | null> {
  if (!viewer) return null;
  const run = await db.comicRun.findUnique({ where: { id }, select: { ownerId: true, seriesBible: true, credits: { where: { userId: viewer.id }, select: { id: true } } } });
  if (!run?.seriesBible || (run.ownerId !== viewer.id && run.credits.length === 0)) return null;
  return { premise: "", cast: "", plans: "", ...(run.seriesBible as Partial<Bible>) };
}
/** Threads that could become an issue: the ones they wrote in that are not in a comic yet. */
async function adaptable(viewer: Viewer, more: Prisma.ThreadWhereInput, take: number) {
  const boards = (await listBoards()).filter((b) => b.inCharacter);
  const rows = await db.thread.findMany({ where: { ...mayAdapt(viewer), category: { in: boards.map((b) => b.slug) }, OR: [{ comicIssue: null }, { comicIssue: { run: { deletedAt: { not: null } } } }], ...more }, orderBy: { lastPostAt: "desc" }, take, select: { id: true, title: true, category: true, lastPostAt: true, author: { select: { username: true } }, _count: { select: { posts: { where: { moderationStatus: "APPROVED" } } } } } });
  return rows.map(({ _count, category, ...t }) => ({ ...t, board: boards.find((b) => b.slug === category)?.name ?? category, posts: _count.posts }));
}
export const threadsToAdapt = (viewer: Viewer, q?: string, take = 40) => adaptable(viewer, { title: q ? { contains: q, mode: "insensitive" } : undefined }, take);
/** The one that somebody came from, if it can become an issue. */
export const threadToAdapt = async (viewer: Viewer, id: string) => (await adaptable(viewer, { id }, 1))[0] ?? null;
export type ThreadChoice = Awaited<ReturnType<typeof threadsToAdapt>>[number];

/** Issues for the picker of a reading order or a book. */
export async function findIssues(viewer: Viewer, q: string, { mine = false, take = 30 }: { mine?: boolean; take?: number } = {}) {
  const run: Prisma.ComicRunWhereInput = { ...onShelf(await isAdult(viewer)), ...(mine && viewer.role !== "ADMIN" && { OR: [{ ownerId: viewer.id }, { credits: { some: { userId: viewer.id } } }] }) };
  const number = q.match(/#?(\d{1,4})\s*$/)?.[1];
  const words = q.replace(/#?\d{1,4}\s*$/, "").trim();
  const text = (t: string): Prisma.ComicIssueWhereInput => ({ OR: [{ title: { contains: t, mode: "insensitive" } }, { run: { title: { contains: t, mode: "insensitive" } } }] });
  const rows = await db.comicIssue.findMany({ where: { AND: [{ ...readable, run }, q ? { OR: [text(q), ...(number && words ? [{ AND: [text(words), { issueNumber: Number(number) }] }] : [])] } : {}] }, orderBy: [{ run: { newestAt: { sort: "desc", nulls: "last" } } }, { runId: "asc" }, { issueNumber: "asc" }], take, select: readerIssue });
  return rows.map((r) => toReader(r, viewer));
}
/** Other comics, for crossovers, ads and the newsstand. */
export async function findRuns(viewer: Viewer | null, q: string, take = 12) {
  const rows = await db.comicRun.findMany({ where: { ...onShelf(await isAdult(viewer)), title: q ? { contains: q, mode: "insensitive" } : undefined }, orderBy: ORDER.newest, take, select: { id: true, title: true, owner: { select: { username: true } }, cover: { select: coverSelect } } });
  return rows.map(({ cover, owner, ...r }) => ({ ...r, by: owner.username, cover: showCover(cover, viewer) }));
}
export type RunChoice = Awaited<ReturnType<typeof findRuns>>[number];

/** The vote of this month: what is in the running, and what this reader voted for. How many votes each has stays a secret until the month is over. */
export async function ballot(viewer: Viewer | null, kind: "COVER" | "LETTER") {
  const adult = await isAdult(viewer);
  const month = monthOf();
  const [mine, past] = await Promise.all([viewer ? db.comicVote.findUnique({ where: { userId_kind_month: { userId: viewer.id, kind, month } }, select: { coverId: true, letterId: true } }) : null, winners(kind, viewer)]);
  const run = onShelf(adult);
  const home = { select: { id: true, title: true } } as const;
  const covers = kind === "COVER" ? await db.comicCover.findMany({ where: inTheRunning(adult), orderBy: { createdAt: "desc" }, take: 120, select: { ...coverSelect, owner: { select: { id: true, username: true } }, runs: { where: run, take: 1, ...home }, issues: { where: { run }, take: 1, select: { issueNumber: true, run: home } }, variants: { where: { run }, take: 1, select: { type: true, finish: true, run: home } } } }) : [];
  const letters = kind === "LETTER" ? await db.comicLetter.findMany({ where: lettersInTheRunning(adult), orderBy: { publishedAt: "desc" }, take: 60, select: { id: true, subject: true, body: true, response: true, author: { select: { id: true, username: true } }, run: home } }) : [];
  return {
    month,
    voted: mine?.coverId ?? mine?.letterId ?? null,
    past,
    covers: covers.map(({ owner, runs, issues, variants, ...c }) => ({ cover: showCover(c, viewer)!, by: owner.username, own: owner.id === viewer?.id, run: runs[0] ?? issues[0]?.run ?? variants[0].run, number: runs[0] ? null : (issues[0]?.issueNumber ?? null), type: runs[0] || issues[0] ? null : variants[0].type, finish: runs[0] || issues[0] ? null : (finishOf(variants[0].finish)?.key ?? null) })),
    letters: letters.map((l) => ({ ...l, own: l.author.id === viewer?.id })),
  };
}
export type Ballot = Awaited<ReturnType<typeof ballot>>;
