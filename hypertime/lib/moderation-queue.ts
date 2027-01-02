import { directory, placeHref, placeName } from "./atlas/directory";
import { pinQueue, pinsWaiting } from "./atlas/pins";
import { db } from "./db";
import { immunityQueue } from "./immunity";
import { fileQueue } from "./nemesis/nemesis";
import { strongest } from "./npcs/cast";
import { npcRange } from "./npcs/limits";
import { scaleQueue } from "./scale/setting";
import { byPlace } from "./teams";
import { eventQueue } from "./timeline/read";
import type { Prisma } from "../generated/prisma/client";

const PAGE = 50;
export const LATE_HOURS = 24;
/** Sheets a moderator still has to read. A deleted NPC keeps its status, in case it comes back. */
const WAITING = { moderationStatus: "PENDING", droppedAt: null } satisfies Prisma.CharacterWhereInput;

/** The sheets boosters have waiting, and which of them for longer than a day. */
export async function boosterSheets(now = new Date()) {
  const sheets = await db.character.findMany({ where: { ...WAITING, user: { boosterTier: { gt: 0 } } }, select: { id: true, submittedAt: true } });
  return { waiting: sheets.length, late: sheets.filter((c) => now.getTime() - c.submittedAt.getTime() > LATE_HOURS * 60 * 60_000).map((c) => c.id) };
}

/** Character sheets, threat files, immunities, Codex drafts and events for the Time Stream. Posts and card pictures go up without waiting. */
export async function getQueue() {
  const [sheets, codex, immunities, scales, events, threats, pins, totals] = await Promise.all([
    db.character.findMany({
      where: WAITING,
      // Boosters first, then whoever has waited longest. They are read sooner, never more kindly.
      orderBy: [{ user: { boosterTier: "desc" } }, { submittedAt: "asc" }],
      take: PAGE * 2,
      include: { user: { select: { id: true, username: true, boosterTier: true } }, stats: true, abilities: { orderBy: { type: "asc" } }, memberships: { orderBy: byPlace, include: { faction: { select: { name: true } } } } },
    }),
    db.codexEntry.findMany({
      where: { moderationStatus: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: PAGE,
      select: { id: true, title: true, category: true, summary: true, imageUrl: true, sourceUrl: true, createdAt: true, importedBy: { select: { id: true, username: true } } },
    }),
    immunityQueue(),
    scaleQueue(),
    eventQueue(PAGE),
    fileQueue(PAGE),
    pinQueue(PAGE),
    Promise.all([
      db.character.groupBy({ by: ["isNpc"], where: WAITING, _count: true }),
      db.codexEntry.count({ where: { moderationStatus: "PENDING" } }),
      db.timelineEvent.count({ where: { moderationStatus: "PENDING" } }),
      pinsWaiting(),
    ]),
  ]);
  // Editing a sheet clears its comment, so what was asked for last time comes from the log.
  const asked = await db.moderationAction.findMany({
    where: { targetType: "CHARACTER", action: "DENY", targetId: { in: sheets.map((c) => c.id) } },
    orderBy: { createdAt: "desc" },
    distinct: ["targetId"],
    select: { targetId: true, comment: true },
  });
  const requests = new Map(asked.map((a) => [a.targetId, a.comment]));
  const all = sheets.map((c) => ({ ...c, lastRequest: requests.get(c.id) ?? null }));
  const cast = all.filter((c) => c.isNpc);
  // How strong an NPC may be follows from the best character of its player.
  const best = new Map(await Promise.all([...new Set(cast.map((c) => c.userId))].map(async (id) => [id, await strongest(db, id)] as const)));
  const npcs = cast.map((c) => {
    const top = best.get(c.userId) ?? null;
    const range = top && npcRange(top.total);
    const total = c.stats?.total ?? 0;
    return { ...c, strongest: top, range, fits: range !== null && total >= range.floor && total <= range.cap };
  });
  const counted = (npc: boolean) => totals[0].find((t) => t.isNpc === npc)?._count ?? 0;
  return { characters: all.filter((c) => !c.isNpc), npcs, files: threats.files, codex, immunities, scales, events, pins, totals: { characters: counted(false), npcs: counted(true), files: threats.total, codex: totals[1], immunities: immunities.length, scales: scales.length, events: totals[2], pins: totals[3] } };
}
export type Queue = Awaited<ReturnType<typeof getQueue>>;

const MAP_GONE: Record<string, true> = { MAP_PIN_DELETE: true, MAP_REGION_DELETE: true, MAP_INCIDENT_CREATE: true, MAP_INCIDENT_DELETE: true };
const GONE: Record<string, true> = { COMIC_HARD_DELETE: true, COMIC_ORDER_REMOVE: true, COMIC_TRADE_REMOVE: true, COMIC_LETTER_REMOVE: true };
/** The latest actions, each with the name and address of what it was done to. Deleted targets have neither. */
export async function getModerationLog(take = 60, where?: Prisma.ModerationActionWhereInput) {
  const actions = await db.moderationAction.findMany({ where, orderBy: { createdAt: "desc" }, take, include: { moderator: { select: { username: true } } } });
  const ids = (type: string) => actions.filter((a) => a.targetType === type).map((a) => a.targetId);
  const [characters, posts, threads, codex, users, pictures, discord, boosters, events, eras, branches, threats] = await Promise.all([
    db.character.findMany({ where: { id: { in: ids("CHARACTER") } }, select: { id: true, name: true, alias: true } }),
    db.post.findMany({ where: { id: { in: ids("POST") } }, select: { id: true, author: { select: { username: true } }, thread: { select: { id: true, title: true } } } }),
    db.thread.findMany({ where: { id: { in: ids("THREAD") } }, select: { id: true, title: true } }),
    db.codexEntry.findMany({ where: { id: { in: ids("CODEX") } }, select: { id: true, title: true } }),
    db.user.findMany({ where: { id: { in: ids("USER") } }, select: { id: true, username: true } }),
    db.cardPicture.findMany({ where: { id: { in: ids("CARD_PICTURE") } }, select: { id: true, character: { select: { id: true, name: true, alias: true } } } }),
    db.discordConfig.findMany({ where: { id: { in: ids("DISCORD_CONFIG") } }, select: { id: true, key: true } }),
    db.booster.findMany({ where: { id: { in: ids("BOOSTER") } }, select: { id: true, name: true } }),
    db.timelineEvent.findMany({ where: { id: { in: ids("TIMELINE_EVENT") } }, select: { id: true, title: true } }),
    db.timelineEra.findMany({ where: { id: { in: ids("TIMELINE_ERA") } }, select: { id: true, name: true, order: true } }),
    db.timelineBranch.findMany({ where: { id: { in: ids("TIMELINE_BRANCH") } }, select: { id: true, name: true } }),
    db.threatFile.findMany({ where: { id: { in: ids("THREAT_FILE") } }, select: { id: true, character: { select: { id: true, name: true, alias: true } } } }),
  ]);
  const [dir, pins] = await Promise.all([directory(), db.mapPin.findMany({ where: { id: { in: ids("MAP_PIN") } }, select: { id: true, name: true, world: { select: { key: true } } } })]);
  const places = ids("MAP_REGION").flatMap((id) => dir.place.get(id) ?? []);
  const byWhom = { select: { handle: true } } as const;
  const [posted, commented, statuses, reports, phones] = await Promise.all([
    db.pulsePost.findMany({ where: { id: { in: ids("PULSE_POST") } }, select: { id: true, author: byWhom } }),
    db.pulseComment.findMany({ where: { id: { in: ids("PULSE_COMMENT") } }, select: { id: true, postId: true, author: byWhom } }),
    db.pulseStatus.findMany({ where: { id: { in: ids("PULSE_STATUS") } }, select: { id: true, account: byWhom } }),
    db.phoneReport.findMany({ where: { id: { in: ids("PHONE_REPORT") } }, select: { id: true, kind: true, reported: { select: { username: true } } } }),
    db.phoneAccount.findMany({ where: { id: { in: ids("PHONE_ACCOUNT") } }, select: { id: true, handle: true } }),
  ]);
  const runName = { select: { id: true, title: true } } as const;
  const [runs, art, ads, letters, orders, trades, noPrizes] = await Promise.all([
    db.comicRun.findMany({ where: { id: { in: ids("COMIC_RUN") } }, ...runName }),
    db.comicPicture.findMany({ where: { id: { in: ids("COMIC_COVER") } }, select: { id: true, owner: { select: { username: true } } } }),
    db.comicHouseAd.findMany({ where: { id: { in: ids("COMIC_AD") } }, select: { id: true, headline: true, run: runName } }),
    db.comicLetter.findMany({ where: { id: { in: ids("COMIC_LETTER") } }, select: { id: true, run: runName } }),
    db.comicReadingOrder.findMany({ where: { id: { in: ids("COMIC_ORDER") } }, ...runName }),
    db.comicTradePaperback.findMany({ where: { id: { in: ids("COMIC_TRADE") } }, ...runName }),
    db.comicNoPrize.findMany({ where: { id: { in: ids("NO_PRIZE") } }, select: { id: true, run: runName } }),
  ]);
  const targets = new Map<string, { title: string; href: string }>([
    ...posted.map((p) => [p.id, { title: `a post by @${p.author.handle}`, href: `/phone/pulse/${p.id}` }] as const),
    ...commented.map((c) => [c.id, { title: `a comment by @${c.author.handle}`, href: `/phone/pulse/${c.postId}` }] as const),
    ...statuses.map((s) => [s.id, { title: `a status by @${s.account.handle}`, href: `/phone/pulse/${s.account.handle}` }] as const),
    ...reports.map((r) => [r.id, { title: `${{ DM_REPORT: "a message", GROUP_REPORT: "a group", WALLPAPER_REPORT: "a wallpaper", PULSE_REPORT: "a Pulse post" }[r.kind]}${r.reported ? ` of ${r.reported.username}` : ""}`, href: r.reported ? `/u/${r.reported.username}` : "/moderation?tab=phone" }] as const),
    ...phones.map((p) => [p.id, { title: `@${p.handle}`, href: `/phone/pulse/${p.handle}` }] as const),
    ...characters.map((c) => [c.id, { title: c.alias || c.name, href: `/characters/${c.id}` }] as const),
    ...posts.map((p) => [p.id, { title: `${p.author.username} in “${p.thread.title}”`, href: `/threads/${p.thread.id}#post-${p.id}` }] as const),
    ...threads.map((t) => [t.id, { title: t.title, href: `/threads/${t.id}` }] as const),
    ...codex.map((c) => [c.id, { title: c.title, href: `/codex/${c.id}` }] as const),
    ...users.map((u) => [u.id, { title: u.username, href: `/u/${u.username}` }] as const),
    ...pictures.map((p) => [p.id, { title: `a card picture for ${p.character.alias || p.character.name}`, href: `/characters/${p.character.id}` }] as const),
    ...threats.map((t) => [t.id, { title: `the threat file of ${t.character.alias || t.character.name}`, href: `/characters/${t.character.id}` }] as const),
    ...events.map((e) => [e.id, { title: e.title, href: `/timeline#event-${e.id}` }] as const),
    ...eras.map((e) => [e.id, { title: e.name, href: `/timeline#era-${e.order}` }] as const),
    ...branches.map((b) => [b.id, { title: b.name, href: "/timeline" }] as const),
    ...boosters.map((b) => [b.id, { title: `${b.name} on Discord`, href: "/admin?tab=boosters" }] as const),
    ...discord.map((d) => {
      const [what, , slug] = d.key.split(":");
      return [d.id, slug ? { title: `${what} for ${slug}`, href: `/factions/${slug}` } : { title: d.key, href: "/admin?tab=discord" }] as const;
    }),
    ...pins.map((p) => [p.id, { title: p.name, href: `/maps/${p.world.key}?pin=${p.id}` }] as const),
    ...places.map((p) => [p.id, { title: placeName(dir, p.id)!, href: placeHref(p) }] as const),
    ...runs.map((r) => [r.id, { title: r.title, href: `/comics/runs/${r.id}` }] as const),
    ...art.map((p) => [p.id, { title: `a comic picture of ${p.owner.username}`, href: `/u/${p.owner.username}` }] as const),
    ...ads.map((x) => [x.id, { title: `the ad “${x.headline}” in ${x.run.title}`, href: `/comics/runs/${x.run.id}` }] as const),
    ...letters.map((l) => [l.id, { title: l.run.title, href: `/comics/runs/${l.run.id}#letters` }] as const),
    ...orders.map((o) => [o.id, { title: o.title, href: `/comics/reading-orders/${o.id}` }] as const),
    ...trades.map((t) => [t.id, { title: t.title, href: `/comics/trades/${t.id}` }] as const),
    ...noPrizes.map((n) => [n.id, { title: `a mistake in ${n.run.title}`, href: `/comics/runs/${n.run.id}` }] as const),
  ]);
  return actions.map((a) => {
    // Whatever is gone for good leaves its name in the comment.
    const deleted = a.action === "TIMELINE_EVENT_DELETE" ? { title: a.comment ?? "an event", href: "/timeline" } : a.action === "NPC_HARD_DELETE" ? { title: a.comment ?? "an NPC", href: "/admin?tab=npcs" } : a.action === "PHONE_RESERVE" || a.action === "PHONE_RELEASE" ? { title: a.comment ?? "a handle", href: "/admin?tab=phone" }  : MAP_GONE[a.action] ? { title: a.comment ?? "something on the maps", href: "/maps" } : GONE[a.action] ? { title: a.comment ?? "something from the rack", href: "/rack" } : null;
    const target = deleted ?? targets.get(a.targetId) ?? null;
    // Some actions note down the name as well, for when it is gone. It is not said twice.
    return { id: a.id, action: a.action, targetType: a.targetType, comment: deleted || a.comment === target?.title ? null : a.comment, createdAt: a.createdAt, moderator: a.moderator.username, target };
  });
}
export type LogEntry = Awaited<ReturnType<typeof getModerationLog>>[number];
