import { randomUUID } from "node:crypto";
import { DiscordAPIError, EmbedBuilder, GuildScheduledEventStatus, type GuildTextBasedChannel, type MessageCreateOptions } from "discord.js";
import { activeBan } from "../ban-rules";
import { listBoards } from "../boards";
import { comicQueue } from "../comics/desk";
import { LIVE } from "../comics/kinds";
import { winners } from "../comics/read";
import type { CombatLog } from "../combat-engine";
import { db } from "../db";
import { registry } from "../immunity";
import { boosterSheets, getModerationLog, getQueue, LATE_HOURS } from "../moderation-queue";
import { notify } from "../notify";
import { takeToken } from "../rate-limit";
import type { Sheet } from "../sheet-diff";
import { siteUrl } from "../site-url";
import { byPlace, teamLine } from "../teams";
import { wantedList } from "../wanted";
import { at, calledBy, characterReview, codexReview, COLOR, cornerField, embed, eventReview, fixedPointCard, immunityReview, immunityWords, link, npcReview, row, scaleReview, threadCard, turnLine, wantedCard, withPicture, type FeedThread } from "./cards";
import { boardCard, bossesSince, callCard, callClosed, endLine, lastMoves, threatReview } from "./bosses";
import * as skirmish from "./skirmishes";
import { pinReview } from "./atlas";
import { comicCard, comicPending, comicSelect, adReview, monthCard, noPrizeReview, pictureReview, runReview } from "./comics";
import { boosterPlaces, boosterPosts, boosters, lookSoon } from "./boosters";
import { channelFor, edit, FORUM_ROLES, forumRole, getSettings, guild, harmless, memberOf, ping, PINGS, saveSettings, teamsHere } from "./home";
import { arrivals, thanks } from "./invites";
import { makeForumRole, settleRoles } from "./menus";
import { dm, remember, rowsFor, type State } from "./notes";
import { rewordMenus, rewordRules } from "./posts";
import { teamRooms } from "./team-rooms";
import { clip, count, plain, stack, toDiscord } from "./text";
import { voice } from "./voice";
import type { Prisma } from "../../generated/prisma/client";

/**
 * Keeps Discord in step with the forum. Nothing here is told what happened: each job compares the
 * database with what Skeets has already posted, and posts the difference. So a restart, or an hour
 * without Discord, costs nothing, and nothing is ever posted twice.
 */

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** After a long time away, only the last two days are caught up on. */
const since = () => new Date(Math.max(Date.now() - 2 * DAY, new Date(getSettings().since!).getTime()));

const SILENT = { parse: [] };
/** Takes down a message Skeets sent earlier, if it is still there. */
async function unpost(post: { channelId: string | null; messageId: string | null }) {
  const channel = post.channelId && (guild()?.channels.cache.get(post.channelId) as GuildTextBasedChannel | undefined);
  if (channel && post.messageId) await channel.messages.delete(post.messageId).catch((error) => void (error instanceof DiscordAPIError || console.error(error)));
}

/** Marks everything that is already on the forum as old news, the first time Skeets starts. */
export async function settleIn(guildId: string) {
  await saveSettings({ guildId, since: new Date().toISOString() });
  const [claimed, threads] = await Promise.all([
    db.character.findMany({ where: { claimedAs: { not: null } }, select: { id: true } }),
    db.thread.findMany({ where: { posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } }, select: { id: true } }),
  ]);
  const keys = [...claimed.map((c) => `claim:${c.id}`), ...threads.map((t) => `thread:${t.id}`)];
  await db.discordPost.createMany({ data: keys.map((key) => ({ key, open: false })), skipDuplicates: true });
}

// ---- News and claims

async function news() {
  const { channel } = channelFor("news");
  if (!channel) return;
  const items = await db.announcement.findMany({ where: { dropped: null, publishedAt: { gt: since() } }, orderBy: { publishedAt: "asc" }, take: 20, include: { author: { select: { username: true } } } });
  const posted = await rowsFor(items.map((n) => `news:${n.id}`));
  for (const n of items) {
    if (posted.has(`news:${n.id}`)) continue;
    const { newsPing } = getSettings();
    const call = newsPing === "here" ? { text: "@here ", allowedMentions: { parse: ["everyone" as const] } } : newsPing === "events" ? ping(PINGS.events) : newsPing === "players" ? ping(FORUM_ROLES[0]) : ping("");
    const message = await channel.send({
      content: `${call.text}${voice.news()}`,
      allowedMentions: call.allowedMentions,
      embeds: [embed(plain(n.title)).setURL(at("/announcements")).setDescription(clip(toDiscord(n.content, siteUrl()), 3800)).setFooter({ text: `From ${n.author.username}` }).setTimestamp(n.publishedAt)],
    });
    await remember(`news:${n.id}`, { channelId: channel.id, messageId: message.id });
    if (n.pinned) await message.pin().catch(() => null);
  }
}

/** Everybody hears about a Fixed Point once, whether it was new or an event that became one. */
async function fixedPoints() {
  const { channel } = channelFor("news");
  if (!channel) return;
  const made = await db.moderationAction.findMany({ where: { action: "TIMELINE_FIXED_POINT_CREATE", createdAt: { gt: since() } }, orderBy: { createdAt: "asc" }, take: 20, select: { targetId: true } });
  if (made.length === 0) return;
  const posted = await rowsFor(made.map((m) => `fixed:${m.targetId}`));
  const fresh = [...new Set(made.map((m) => m.targetId))].filter((id) => !posted.has(`fixed:${id}`));
  for (const id of fresh) {
    const event = await db.timelineEvent.findFirst({ where: { id, type: "FIXED_POINT", branchId: null }, include: { era: true, author: { select: { username: true } } } });
    if (!event) continue;
    const message = await channel.send({ content: voice.fixedPoint(), allowedMentions: SILENT, ...fixedPointCard(event) });
    await remember(`fixed:${id}`, { channelId: channel.id, messageId: message.id });
  }
}

/** One message when a comic comes out, and one for each issue after that. The older ones stay, so the channel tells the story of the comic too. */
async function comics() {
  const { channel } = channelFor("feed");
  if (!channel) return;
  const [out, known] = await Promise.all([
    db.comicRun.findMany({ where: { deletedAt: null, status: { in: [...LIVE] }, newestAt: { gt: since() } }, orderBy: { newestAt: "asc" }, take: 30, select: { ...comicSelect, canonizedAt: true } }),
    db.discordPost.findMany({ where: { key: { startsWith: "comic:" }, open: true } }),
  ]);
  const posted = new Map(known.map((k) => [k.key, k]));
  for (const run of out) {
    const latest = run.issues[0]?.issueNumber;
    if (latest === undefined) continue;
    const key = `comic:${run.id}`;
    const post = posted.get(key);
    const last = Number((post?.state as State | undefined)?.issue ?? 0);
    if (post && last >= latest) continue;
    // One from before Skeets was here has no message, but its next issue is no first appearance either.
    const first = !post && run.canonizedAt !== null && run.canonizedAt > since();
    const message = await channel.send({ content: first ? voice.comic() : voice.issue(), allowedMentions: SILENT, ...comicCard(run, first) });
    await remember(key, { channelId: channel.id, messageId: message.id, open: true, state: { issue: latest } });
  }
  // A comic that was taken off the rack takes its last message with it.
  const ids = known.map((k) => k.key.slice(6));
  const still = new Set((await db.comicRun.findMany({ where: { id: { in: ids }, deletedAt: null, status: { in: [...LIVE] } }, select: { id: true } })).map((r) => r.id));
  for (const post of known.filter((k) => !still.has(k.key.slice(6)))) {
    await unpost(post);
    await db.discordPost.deleteMany({ where: { key: post.key } });
  }
}

/** Who won the month, once, in one message. */
async function comicMonths() {
  const { channel } = channelFor("news");
  if (!channel) return;
  const fresh = await db.comicWinner.findMany({ where: { createdAt: { gt: since() } }, distinct: ["month"], orderBy: { month: "asc" }, select: { month: true } });
  if (fresh.length === 0) return;
  const posted = await rowsFor(fresh.map((f) => `month:${f.month}`));
  // As a guest sees them: a cover that only adults may see is named here, and not shown.
  const [covers, letters] = await Promise.all([winners("COVER", null, 12), winners("LETTER", null, 12)]);
  for (const { month } of fresh) {
    if (posted.has(`month:${month}`)) continue;
    const list = [...covers.map((w) => ({ ...w, kind: "COVER" as const })), ...letters.map((w) => ({ ...w, kind: "LETTER" as const }))].filter((w) => w.month === month).map(({ cover, letter, ...w }) => ({ ...w, cover: cover?.src ?? null, words: letter }));
    if (list.length === 0) continue;
    const message = await channel.send({ content: voice.month(), allowedMentions: SILENT, ...monthCard(month, list) });
    await remember(`month:${month}`, { channelId: channel.id, messageId: message.id });
  }
}

async function claims() {
  const { channel } = channelFor("claims");
  const freed = await db.announcement.findMany({ where: { dropped: { not: null }, publishedAt: { gt: since() } }, orderBy: { publishedAt: "asc" }, take: 20, include: { character: { select: { kind: true } } } });
  const told = await rowsFor(freed.map((n) => `freed:${n.id}`));
  for (const n of freed) {
    if (told.has(`freed:${n.id}`)) continue;
    const canon = n.character?.kind === "CANON";
    const call = canon ? ping(PINGS.free) : ping("");
    const message = await channel?.send({
      content: `${call.text}${voice.freed()}`,
      allowedMentions: call.allowedMentions,
      embeds: [embed(plain(n.title), canon ? COLOR.gold : COLOR.quiet).setURL(at("/announcements")).setDescription(plain(n.content))],
      components: canon ? [row(link("/characters/new", "Try out for them"))] : [],
    });
    await remember(`freed:${n.id}`, { channelId: channel?.id, messageId: message?.id });
  }

  const [claimed, known] = await Promise.all([
    db.character.findMany({ where: { claimedAs: { not: null } }, select: { id: true, claimedAs: true, kind: true, portraitUrl: true, reviewedSheet: true, user: { select: { username: true } }, memberships: { orderBy: byPlace, select: { faction: { select: { name: true } } } } } }),
    db.discordPost.findMany({ where: { key: { startsWith: "claim:" } }, select: { key: true } }),
  ]);
  const seen = new Set(known.map((k) => k.key));
  for (const c of claimed) {
    if (seen.delete(`claim:${c.id}`)) continue;
    const name = c.claimedAs!;
    // The name a moderator read. An edit made since may still be unread.
    const real = (c.reviewedSheet as Sheet | null)?.name;
    const canon = c.kind === "CANON";
    const message = await channel?.send({
      content: voice.claimed(),
      allowedMentions: SILENT,
      embeds: [
        withPicture(
          embed(canon ? `${plain(name)} has been claimed` : `${plain(name)} joins the story`, COLOR.green)
            .setURL(at(`/characters/${c.id}`))
            .setDescription(`${canon ? (real && real !== name ? `${plain(real)}, played by` : "Played by") : "An original character by"} **${plain(c.user.username)}**.${c.memberships.length > 0 ? `\n${plain(teamLine(c.memberships.map((m) => m.faction.name)))}` : ""}`),
          c.portraitUrl,
        ),
      ],
    });
    await remember(`claim:${c.id}`, { channelId: channel?.id, messageId: message?.id });
  }
  // Whoever is left has been given up, and can be announced again if they come back.
  if (seen.size > 0) await db.discordPost.deleteMany({ where: { key: { in: [...seen] } } });
}

// ---- The wanted list: one message for each character, gone when they are

async function wanted() {
  const { channel, found } = channelFor("wanted");
  // Shut out for now. What is there stays, so nothing is posted twice once he is let back in.
  if (!channel && found) return;
  const [list, known] = await Promise.all([channel ? wantedList() : [], db.discordPost.findMany({ where: { key: { startsWith: "wanted:" } } })]);
  const posted = new Map(known.map((k) => [k.key, k]));
  for (const w of list.reverse()) {
    const key = `wanted:${w.key}`;
    const post = posted.get(key);
    posted.delete(key);
    const card = wantedCard(w);
    const state = { card: JSON.stringify(card.embeds) };
    if (post && (post.state as State).card === state.card && post.channelId === channel!.id) continue;
    if (post?.channelId === channel!.id && (await edit(post, card))) {
      await remember(key, { channelId: post.channelId, messageId: post.messageId, open: true, state });
      continue;
    }
    if (post) await unpost(post);
    const message = await channel!.send({ allowedMentions: SILENT, ...card });
    await remember(key, { channelId: channel!.id, messageId: message.id, open: true, state });
  }
  for (const post of posted.values()) {
    await unpost(post);
    await db.discordPost.deleteMany({ where: { key: post.key } });
  }
}

// ---- The immunity registry: one message for each, struck through once it ends

async function immunities() {
  const { channel } = channelFor("registry");
  if (!channel) return;
  const rows = (await registry()).reverse();
  const posted = await rowsFor(rows.map((r) => `immune:${r.id}`));
  for (const r of rows) {
    const key = `immune:${r.id}`;
    const post = posted.get(key);
    const over = r.status === "ENDED";
    if (post ? (post.state as State).over === over : over) continue;
    const card = {
      embeds: [
        withPicture(
          embed(over ? `${plain(calledBy(r.character))} is no longer immune` : `${plain(calledBy(r.character))} has an immunity`, over ? COLOR.quiet : COLOR.gold)
            .setURL(at("/registry"))
            .setDescription(over ? `~~${immunityWords(r).split("\n")[0]}~~\nEnded${r.endedReason ? `: ${plain(clip(r.endedReason, 500))}` : "."}` : immunityWords(r))
            .setTimestamp(over ? r.endedAt : r.reviewedAt),
          r.character.portraitUrl,
        ),
      ],
    };
    if (post) {
      await edit(post, card);
      await remember(key, { channelId: post.channelId, messageId: post.messageId, state: { over } });
    } else {
      const message = await channel.send({ allowedMentions: SILENT, ...card });
      await remember(key, { channelId: channel.id, messageId: message.id, state: { over } });
    }
  }
}

// ---- Threads

const feedSelect = {
  id: true, title: true, category: true, locked: true, ending: true,
  author: { select: { username: true } },
  faction: { select: { color: true } },
  posts: { where: { isOpening: true }, take: 1, select: { content: true, character: { select: { name: true, alias: true, portraitUrl: true } } } },
  _count: { select: { posts: { where: { isOpening: false, moderationStatus: "APPROVED" } } } },
} satisfies Prisma.ThreadSelect;

async function feedThread(t: Prisma.ThreadGetPayload<{ select: typeof feedSelect }>): Promise<FeedThread> {
  const latest = await db.post.findFirst({ where: { threadId: t.id, isOpening: false, moderationStatus: "APPROVED" }, orderBy: { createdAt: "desc" }, select: { author: { select: { username: true } }, character: { select: { name: true, alias: true } } } });
  const board = (await listBoards()).find((b) => b.slug === t.category)?.name ?? t.category;
  const [opening] = t.posts;
  return {
    id: t.id, title: t.title, locked: t.locked, ending: t.ending, board, author: t.author.username, content: opening.content,
    speaker: opening.character && calledBy(opening.character), portrait: opening.character?.portraitUrl ?? null, color: t.faction?.color ?? null,
    replies: t._count.posts, latest: latest && (latest.character ? calledBy(latest.character) : latest.author.username),
  };
}

async function feed() {
  const { channel } = channelFor("feed");
  const threads = await db.thread.findMany({
    where: { lastPostAt: { gt: since() }, posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } },
    orderBy: { lastPostAt: "asc" },
    take: 200,
    select: feedSelect,
  });
  const posted = await rowsFor(threads.map((t) => `thread:${t.id}`));
  for (const t of threads) {
    const key = `thread:${t.id}`;
    const post = posted.get(key);
    const state = { replies: t._count.posts, locked: t.locked };
    if (!post) {
      const message = await channel?.send({ content: voice.thread(), allowedMentions: SILENT, ...threadCard(await feedThread(t)) });
      await remember(key, { channelId: channel?.id, messageId: message?.id, open: Boolean(message), state });
    } else if (post.open) {
      const was = post.state as State;
      if (was.replies === state.replies && was.locked === state.locked) continue;
      const kept = await edit(post, threadCard(await feedThread(t)));
      await remember(key, { channelId: post.channelId, messageId: post.messageId, open: kept, state: { ...was, ...state } });
    }
  }
}

/** Somebody deleted their thread, so the message that pointed to it goes as well. deletePost() in lib/forum.ts leaves these behind. */
async function goneThreads() {
  for (const note of await db.discordPost.findMany({ where: { key: { startsWith: "gone:" } }, take: 20 })) {
    await unpost(note);
    await db.discordPost.deleteMany({ where: { key: note.key } });
  }
}

const BUMP_REST = 3 * DAY;

/** Puts an old thread back in front of people. Returns why not, or null when it worked. */
export async function bump(threadId: string, by: { id: string; username: string }): Promise<string | null> {
  const { channel, problem } = channelFor("feed");
  if (!channel) return problem;
  const t = await db.thread.findFirst({ where: { id: threadId, posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } }, select: { ...feedSelect, lastPostAt: true } });
  if (!t) return "My databanks have no thread by that name.";
  if (t.locked) return "That thread is locked, so there is nothing left to answer.";
  if (Date.now() - t.lastPostAt.getTime() < DAY) return "Somebody posted there in the last day. It does not need reviving yet.";
  const post = (await rowsFor([`thread:${t.id}`])).get(`thread:${t.id}`);
  const last = Number((post?.state as State | undefined)?.bumped ?? 0);
  if (Date.now() - last < BUMP_REST) return `That one was bumped <t:${Math.floor(last / 1000)}:R>. Give it three days between bumps.`;
  if (!takeToken(`bump:${by.id}`, 3, DAY)) return "Three bumps a day is the limit. Even history needs a rest.";
  const message = await channel.send({ content: voice.bump(plain(by.username)), allowedMentions: SILENT, ...threadCard(await feedThread(t)) });
  await remember(`thread:${t.id}`, { channelId: channel.id, messageId: message.id, open: true, state: { replies: t._count.posts, locked: t.locked, bumped: Date.now() } });
  return null;
}

/** Tells an author, once, that a story of theirs has gone quiet. A thread nobody answered is locked after seven days. */
async function quietThreads() {
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  const threads = await db.thread.findMany({
    // A boss fight and a skirmish have a clock of their own.
    where: { locked: false, pinned: false, lastPostAt: { gt: ago(14), lt: ago(5) }, encounters: { none: { status: { in: ["ACTIVE", "CHALLENGED"] }, kind: { in: ["BOSS", "SKIRMISH"] } } }, posts: { some: { isOpening: true, moderationStatus: "APPROVED" } } },
    select: { id: true, title: true, authorId: true, lastPostAt: true, _count: { select: { posts: { where: { isOpening: false, moderationStatus: { not: "DENIED" } } } } } },
  });
  const keyOf = (t: (typeof threads)[number]) => `quiet:${t.id}:${t.lastPostAt.getTime()}`;
  const told = await rowsFor(threads.map(keyOf));
  for (const t of threads) {
    const answered = t._count.posts > 0;
    if (told.has(keyOf(t)) || (answered && t.lastPostAt > ago(7))) continue;
    await remember(keyOf(t));
    await notify(t.authorId, {
      type: "THREAD",
      title: answered ? "Your thread has gone quiet" : "Nobody has answered your thread yet",
      body: answered ? `"${t.title}" has had no replies for a week.` : `"${t.title}" locks after seven days without a reply. Share it in open scenes on Discord, or use /bump.`,
      href: `/threads/${t.id}`,
    });
  }
}

// ---- Fights: one message for each, kept up to date like a scoreboard

async function fights() {
  const { channel } = channelFor("fights");
  if (!channel) return;
  const encounters = await db.encounter.findMany({
    where: { kind: "DUEL", updatedAt: { gt: since() }, status: { in: ["ACTIVE", "ENDED"] } },
    orderBy: { updatedAt: "asc" },
    take: 50,
    include: { thread: { select: { id: true, title: true } }, combatants: { include: { character: { select: { id: true, name: true, alias: true } } } } },
  });
  const posted = await rowsFor(encounters.map((e) => `fight:${e.id}`));
  for (const e of encounters) {
    const key = `fight:${e.id}`;
    const post = posted.get(key);
    const over = e.status === "ENDED";
    const stamp = e.updatedAt.getTime();
    if (post && (!post.open || (post.state as State).stamp === stamp)) continue;
    if (!post && over && !e.winnerId) continue;
    const turns = await db.post.findMany({ where: { threadId: e.thread.id, kind: "COMBAT", combatLog: { path: ["encounterId"], equals: e.id } }, orderBy: { createdAt: "desc" }, take: 3, select: { combatLog: true } });
    const corners = e.combatants.sort((a, b) => Number(b.challenger) - Number(a.challenger)).map((c) => ({ ...c, name: calledBy(c.character) }));
    const winner = corners.find((c) => c.characterId === e.winnerId);
    const next = corners.find((c) => c.characterId === e.turnCharacterId);
    const draw = over && !winner && (turns[0]?.combatLog as unknown as CombatLog | undefined)?.events?.some((x) => x.type === "time");
    const card = {
      embeds: [
        embed(over ? (winner ? `${plain(winner.name)} wins` : draw ? "Nobody wins this one" : "The fight was called off") : `${corners.map((c) => plain(c.name)).join(" against ")}`, over ? (winner ? COLOR.green : COLOR.quiet) : COLOR.red)
          .setURL(at(`/threads/${e.thread.id}#fight`))
          .setDescription([`In **${plain(e.thread.title)}**`, ...turns.reverse().map((t) => turnLine(t.combatLog as unknown as CombatLog))].join("\n"))
          .addFields(corners.map((c) => cornerField(c, c === winner ? "🏆 " : "")))
          .setFooter({ text: over ? count(e.round, "round") : `Round ${e.round}. ${next ? `${next.name} to move.` : ""}` }),
      ],
      components: [row(link(`/threads/${e.thread.id}#fight`, over ? "Read the fight" : "Watch the fight"))],
    };
    if (post) {
      const kept = await edit(post, card);
      await remember(key, { channelId: post.channelId, messageId: post.messageId, open: kept && !over, state: { stamp } });
    } else {
      const call = ping(PINGS.fights);
      const message = await channel.send({ content: `${call.text}${voice.fight()}`, allowedMentions: call.allowedMentions, ...card });
      await remember(key, { channelId: channel.id, messageId: message.id, open: !over, state: { stamp } });
    }
  }
}

// ---- Boss fights: a call for heroes first, then a scoreboard, and a line when it is over

async function bossFights() {
  const { channel } = channelFor("fights");
  if (!channel) return;
  const list = await bossesSince(since());
  const [callKey, boardKey] = [(id: string) => `boss:${id}:call`, (id: string) => `boss:${id}:board`];
  const posted = await rowsFor(list.flatMap((f) => [callKey(f.id), boardKey(f.id)]));
  for (const f of list) {
    const [call, board] = [posted.get(callKey(f.id)), posted.get(boardKey(f.id))];
    if (!f.startedAt && !f.outcome) {
      // Whoever is asked by name hears it from the forum. The rest would only be reading about a closed door.
      if (!call && f.join === "INVITE") continue;
      const card = callCard(f);
      const state = { card: JSON.stringify(card.embeds) };
      if (call?.open && (call.state as State).card === state.card) continue;
      if (call) {
        if (call.open) await remember(callKey(f.id), { channelId: call.channelId, messageId: call.messageId, open: await edit(call, card), state });
        continue;
      }
      const to = ping(PINGS.fights);
      const message = await channel.send({ content: `${to.text}${voice.boss()}`, allowedMentions: to.allowedMentions, ...card });
      await remember(callKey(f.id), { channelId: channel.id, messageId: message.id, open: true, state });
      continue;
    }
    if (call?.open) {
      await edit(call, callClosed(f));
      await remember(callKey(f.id), { channelId: call.channelId, messageId: call.messageId, open: false, state: {} });
    }
    const stamp = f.updatedAt.getTime();
    if (!f.startedAt || (board && (!board.open || (board.state as State).stamp === stamp))) continue;
    // The last word waits until the coins are out, because that is when it is known who did the most.
    if (f.outcome && f.outcome !== "CANCELLED" && !f.settledAt) continue;
    if (!board && f.outcome === "CANCELLED") continue;
    const card = boardCard(f, await lastMoves(f));
    if (!board) {
      const message = await channel.send({ content: f.outcome ? endLine(f) : voice.bossFight(), allowedMentions: SILENT, ...card });
      await remember(boardKey(f.id), { channelId: channel.id, messageId: message.id, open: !f.outcome, state: { stamp } });
      continue;
    }
    const kept = await edit(board, card);
    await remember(boardKey(f.id), { channelId: board.channelId, messageId: board.messageId, open: kept && !f.outcome, state: { stamp } });
    if (kept && f.outcome && f.outcome !== "CANCELLED") await channel.send({ content: endLine(f), allowedMentions: SILENT, ...(board.messageId && board.channelId === channel.id && { reply: { messageReference: board.messageId, failIfNotExists: false } }) });
  }
}

// ---- Skirmishes: a call for people who want to join, then a scoreboard, and a line when it is over

async function skirmishes() {
  const { channel } = channelFor("fights");
  if (!channel) return;
  const list = await skirmish.skirmishesSince(since());
  const [callKey, boardKey] = [(id: string) => `skirmish:${id}:call`, (id: string) => `skirmish:${id}:board`];
  const posted = await rowsFor(list.flatMap((f) => [callKey(f.id), boardKey(f.id)]));
  for (const f of list) {
    const [call, board] = [posted.get(callKey(f.id)), posted.get(boardKey(f.id))];
    if (!f.startedAt && !f.outcome) {
      // Whoever is asked by name hears it from the forum, and a full one needs nobody else.
      if (!call && !skirmish.canWalkIn(f)) continue;
      const card = skirmish.callCard(f);
      const state = { card: JSON.stringify(card.embeds) };
      if (call && (!call.open || (call.state as State).card === state.card)) continue;
      if (call) {
        await remember(callKey(f.id), { channelId: call.channelId, messageId: call.messageId, open: await edit(call, card), state });
        continue;
      }
      const to = ping(PINGS.fights);
      const message = await channel.send({ content: `${to.text}${voice.skirmish()}`, allowedMentions: to.allowedMentions, ...card });
      await remember(callKey(f.id), { channelId: channel.id, messageId: message.id, open: true, state });
      continue;
    }
    if (call?.open) {
      await edit(call, skirmish.callClosed(f));
      await remember(callKey(f.id), { channelId: call.channelId, messageId: call.messageId, open: false, state: {} });
    }
    const stamp = f.updatedAt.getTime();
    if (!f.startedAt || (board && (!board.open || (board.state as State).stamp === stamp))) continue;
    // The last word waits until the coins are out.
    if (f.outcome && f.outcome !== "CANCELLED" && !f.settledAt) continue;
    if (!board && f.outcome === "CANCELLED") continue;
    const card = skirmish.boardCard(f, await skirmish.lastMoves(f));
    if (!board) {
      const message = await channel.send({ content: f.outcome ? skirmish.endLine(f) : voice.skirmishFight(), allowedMentions: SILENT, ...card });
      await remember(boardKey(f.id), { channelId: channel.id, messageId: message.id, open: !f.outcome, state: { stamp } });
      continue;
    }
    const kept = await edit(board, card);
    await remember(boardKey(f.id), { channelId: board.channelId, messageId: board.messageId, open: kept && !f.outcome, state: { stamp } });
    if (kept && f.outcome && f.outcome !== "CANCELLED") await channel.send({ content: skirmish.endLine(f), allowedMentions: SILENT, ...(board.messageId && board.channelId === channel.id && { reply: { messageReference: board.messageId, failIfNotExists: false } }) });
  }
}

// ---- The review queue

async function rivalsOf(c: { id: string; kind: string; name: string }) {
  if (c.kind !== "CANON") return { holder: null, others: 0 };
  const same = { id: { not: c.id }, kind: "CANON" as const, name: { equals: c.name, mode: "insensitive" as const } };
  const [holder, others] = await Promise.all([
    db.character.findFirst({ where: { ...same, claimedAs: { not: null } }, select: { user: { select: { username: true } } } }),
    db.character.count({ where: { ...same, isNpc: false, claimedAs: null, moderationStatus: "PENDING" } }),
  ]);
  return { holder: holder?.user.username ?? null, others };
}

const reviewKey = (type: string, id: string) => `review:${type}:${id}`;

async function review() {
  const { channel } = channelFor("review");
  if (!channel) return;
  // His channel is for staff, so they see here what they see on the desk.
  const [queue, rack] = await Promise.all([getQueue(), comicQueue(50, { id: "", role: "MODERATOR" })]);
  const waiting = [
    ...(await Promise.all(queue.characters.map(async (c) => ({ key: reviewKey("CHARACTER", c.id), seen: c.updatedAt, card: characterReview(c, await rivalsOf(c)) })))),
    ...queue.npcs.map((c) => ({ key: reviewKey("CHARACTER", c.id), seen: c.updatedAt, card: npcReview(c) })),
    ...queue.codex.map((c) => ({ key: reviewKey("CODEX", c.id), seen: c.createdAt, card: codexReview(c) })),
    ...queue.events.map((e) => ({ key: reviewKey("TIMELINE_EVENT", e.id), seen: e.updatedAt, card: eventReview(e) })),
    ...queue.pins.map((p) => ({ key: reviewKey("MAP_PIN", p.id), seen: p.updatedAt, card: pinReview(p) })),
    ...queue.files.map((r) => ({ key: reviewKey("THREAT_FILE", r.id), seen: r.updatedAt, card: threatReview(r) })),
    ...queue.immunities.map((r) => ({ key: reviewKey("IMMUNITY", r.id), seen: r.createdAt, card: immunityReview(r) })),
    ...queue.scales.map((r) => ({ key: reviewKey("SCALE", r.id), seen: r.scaleAskAt, card: scaleReview(r) })),
    ...rack.runs.map((r) => ({ key: reviewKey("COMIC_RUN", r.id), seen: r.updatedAt, card: runReview(r) })),
    ...rack.pictures.map((p) => ({ key: reviewKey("COMIC_COVER", p.id), seen: p.updatedAt, card: pictureReview(p) })),
    ...rack.ads.map((a) => ({ key: reviewKey("COMIC_AD", a.id), seen: a.updatedAt, card: adReview(a) })),
    ...rack.noPrizes.map((n) => ({ key: reviewKey("NO_PRIZE", n.id), seen: n.createdAt, card: noPrizeReview(n) })),
  ];
  const posted = await rowsFor(waiting.map((w) => w.key));
  for (const { key, seen, card } of waiting) {
    const post = posted.get(key);
    // The card itself is compared too, so a rival trying out shows up on the ones already posted.
    const state = { seen: seen.getTime(), card: JSON.stringify(card.embeds) };
    const was = post?.state as State | undefined;
    if (post?.open && was?.seen === state.seen && was?.card === state.card) continue;
    if (post?.open && (await edit(post, card))) await remember(key, { channelId: post.channelId, messageId: post.messageId, open: true, state });
    else {
      const message = await channel.send({ allowedMentions: SILENT, ...card });
      await remember(key, { channelId: channel.id, messageId: message.id, open: true, state });
    }
  }

  // Whatever is still open but no longer waiting has been decided, here or on the website.
  const current = new Set(waiting.map((w) => w.key));
  const open = (await db.discordPost.findMany({ where: { key: { startsWith: "review:" }, open: true } })).filter((r) => !current.has(r.key));
  for (const post of open) {
    const [, type, id] = post.key.split(":");
    // Beyond the first fifty of a kind, a card can be waiting without being in the queue above.
    if (await stillPending(type, id)) continue;
    await closeReview(post, type, id);
  }
}

async function stillPending(type: string, id: string) {
  if (type === "IMMUNITY") return (await db.immunity.count({ where: { id, status: { in: ["ASKED", "GRANTED"] } } })) > 0;
  if (type === "SCALE") return (await db.character.count({ where: { id, scaleAsk: { not: null }, droppedAt: null } })) > 0;
  const comic = await comicPending(type, id);
  if (comic !== null) return comic;
  const where = { id, moderationStatus: "PENDING" as const };
  return (type === "CHARACTER" ? await db.character.count({ where: { ...where, droppedAt: null } }) : type === "CODEX" ? await db.codexEntry.count({ where }) : type === "TIMELINE_EVENT" ? await db.timelineEvent.count({ where }) : type === "MAP_PIN" ? await db.mapPin.count({ where }) : type === "THREAT_FILE" ? await db.threatFile.count({ where: { ...where, character: { droppedAt: null } } }) : 0) > 0;
}

/** How a request ended, in the shape of a line from the staff log. */
async function immunityOutcome(id: string) {
  const r = await db.immunity.findUnique({ where: { id }, include: { reviewedBy: { select: { username: true } }, character: { select: { userId: true } } } });
  if (!r) return null;
  if (r.reviewedAt) return { action: "APPROVE", moderator: { username: r.reviewedBy?.username ?? "somebody who left" }, createdAt: r.reviewedAt, comment: null };
  if (!r.endedAt || !r.endedById || r.endedById === r.character.userId) return null;
  const by = await db.user.findUnique({ where: { id: r.endedById }, select: { username: true } });
  return { action: "DENY", moderator: { username: by?.username ?? "somebody who left" }, createdAt: r.endedAt, comment: r.endedReason };
}

/** What came of a request for another scale. Taken back, it just closes. */
async function scaleOutcome(id: string) {
  const last = await db.moderationAction.findFirst({ where: { targetType: "CHARACTER", targetId: id, action: { in: ["GRANT_SCALE", "DENY_SCALE", "SET_SCALE"] }, createdAt: { gt: new Date(Date.now() - DAY) } }, orderBy: { createdAt: "desc" }, include: { moderator: { select: { username: true } } } });
  return last && { action: last.action === "DENY_SCALE" ? "DENY" : "APPROVE", moderator: last.moderator, createdAt: last.createdAt, comment: last.comment };
}

/** Posts and pictures used to wait here as well. A card for one of those closes by itself, because it is up now. */
const FREE = ["POST", "CARD_PICTURE"];

async function closeReview(post: { key: string; channelId: string | null; messageId: string | null; state: Prisma.JsonValue }, type: string, id: string) {
  const last = type === "IMMUNITY" ? await immunityOutcome(id) : type === "SCALE" ? await scaleOutcome(id) : await db.moderationAction.findFirst({ where: { targetType: type, targetId: id, action: { in: ["APPROVE", "DENY", "TIMELINE_EVENT_APPROVE", "TIMELINE_EVENT_DENY", "NO_PRIZE_AWARD", "NO_PRIZE_DECLINE"] } }, orderBy: { createdAt: "desc" }, include: { moderator: { select: { username: true } } } });
  const [old] = JSON.parse(String((post.state as State).card ?? "[{}]"));
  const ok = last?.action.endsWith("APPROVE") || last?.action === "NO_PRIZE_AWARD";
  const e = new EmbedBuilder()
    .setAuthor(old.author ?? null)
    .setTitle(old.title ?? "Submission")
    .setURL(old.url ?? null)
    .setColor(!last ? COLOR.quiet : ok ? COLOR.green : COLOR.red)
    .setDescription(clip([String(old.description ?? "").split("\n")[0], last ? `**${ok ? "Approved" : "Sent back"}** by **${plain(last.moderator.username)}** <t:${Math.floor(last.createdAt.getTime() / 1000)}:R>.` : FREE.includes(type) ? "This is up now. Posts and pictures no longer wait for a moderator." : "Withdrawn by its author.", last?.comment && `> ${clip(plain(last.comment), 900)}`].filter(Boolean).join("\n"), 4000));
  await edit(post, { embeds: [e], components: [] });
  await db.discordPost.update({ where: { key: post.key }, data: { open: false, state: {} } });
}

/** One ping for each character who has waited two days, or one day if a booster sent them in, and never a second one for the same character. */
async function overdue() {
  const { channel } = channelFor("review");
  if (!channel) return;
  const [characters, theirs] = await Promise.all([db.character.findMany({ where: { moderationStatus: "PENDING", droppedAt: null, submittedAt: { lt: new Date(Date.now() - 2 * DAY) } }, select: { id: true } }), boosterSheets()]);
  const boosted = new Set(theirs.late.map((id) => reviewKey("CHARACTER", id)));
  const ids = [...new Set([...characters.map((c) => reviewKey("CHARACTER", c.id)), ...boosted])];
  const row = (await rowsFor(["overdue"])).get("overdue");
  const told = new Set(((row?.state as { ids?: string[] })?.ids ?? []) as string[]);
  const fresh = ids.filter((id) => !told.has(id));
  if (fresh.length === 0 && ids.length === told.size) return;
  await remember("overdue", { state: { ids } });
  if (fresh.length === 0) return;
  const cards = [...(await rowsFor(fresh)).values()].filter((c) => c.messageId).slice(0, 10);
  const call = ping("moderator");
  const first = fresh.filter((id) => boosted.has(id)).length;
  const words = [fresh.length > first && `${count(fresh.length - first, "character has", "characters have")} waited more than two days.`, first > 0 && `Booster sheets older than ${LATE_HOURS}h: ${boosted.size}.`].filter(Boolean).join(" ");
  await channel.send({
    content: `${call.text}${words} ${voice.dm.QUEUE()}${cards.length ? `\n${cards.map((c) => `https://discord.com/channels/${guild()!.id}/${c.channelId}/${c.messageId}`).join("\n")}` : ""}`,
    allowedMentions: call.allowedMentions,
  });
}

// ---- The staff log

const DID: Record<string, string> = {
  APPROVE: "approved", DENY: "sent back", PUT_BACK: "put back up", RELEASE_COMMENT: "showed the comment on", HIDE_COMMENT: "hid the comment on", LOCK: "locked", UNLOCK: "unlocked", THREAD_SELF_LOCK: "closed their own thread", THREAD_MOD_LOCK: "locked", THREAD_UNLOCK: "unlocked", PIN: "pinned", UNPIN: "unpinned",
  END_FIGHT: "called off the fight in", BAN: "banned", UNBAN: "lifted the ban on", RESET_LINK: "made a password link for", SET_STATS: "set the attributes of", UNRANK: "moved out of the ranking:", RANK: "put back in the ranking:", REMOVE_BANNER: "removed the banner of", REMOVE_POST: "removed a post in", REMOVE_THREAD: "removed the thread", REJECT: "took back the approval of", REMOVE_WANTED: "took a wish off the wanted list for",
  TIMELINE_EVENT_CREATE: "added to the Time Stream", TIMELINE_EVENT_APPROVE: "approved the event", TIMELINE_EVENT_DENY: "sent back the event", TIMELINE_EVENT_DELETE: "took this off the Time Stream:", TIMELINE_FIXED_POINT_CREATE: "made a Fixed Point of", TIMELINE_FIXED_POINT_EDIT: "changed the Fixed Point", TIMELINE_ERA_EDIT: "changed the era", TIMELINE_FLASHPOINT_CREATE: "added the Flashpoint", TIMELINE_BRANCH_CREATE: "opened the branch", TIMELINE_BRANCH_ARCHIVE: "archived the branch",
  PULSE_UP: "let onto Pulse", PULSE_DOWN: "took off Pulse", PULSE_BACK: "put back on Pulse", PHONE_VERIFY: "gave the tick on Pulse to", PHONE_UNVERIFY: "took the tick on Pulse from", PHONE_RESERVE: "kept back a handle:", PHONE_RELEASE: "freed up a handle:", PHONE_DESK: "added a news desk:", PHONE_DESK_EDIT: "changed the news desk", PHONE_DESK_CLOSE: "closed the news desk",
  DISCORD_CONFIG_SET: "chose the Discord", SWAP_WEAKNESS: "approved new weaknesses for", GRANT_IMMUNITY: "gave a first yes to an immunity for", CONFIRM_IMMUNITY: "confirmed an immunity for", DENY_IMMUNITY: "turned down an immunity for", SET_SCALE: "set the scale of", GRANT_SCALE: "gave another scale to", DENY_SCALE: "kept the scale of", SHIFT_SCALE: "changed somebody’s size in a fight in", ALL_OUT: "went all out on somebody much smaller in", END_IMMUNITY: "ended the immunity of", BOOSTER_ADJUST: "changed the booster perks of", EDIT: "edited",
  NPC_DELETE: "deleted the NPC", NPC_TRANSFER: "moved the NPC", NPC_ADOPT: "found a new player for the NPC", NPC_HARD_DELETE: "erased the NPC",
  NEMESIS_DESIGNATE: "chose their Nemesis:", NEMESIS_UNDESIGNATE: "let their Nemesis stand down:", NEMESIS_FILE_CREATE: "wrote a threat file for", NEMESIS_FILE_EDIT: "changed the threat file of", NEMESIS_FILE_DELETE: "deleted the threat file of",
  COMIC_DELETE: "took a comic off the rack:", COMIC_HARD_DELETE: "erased a comic:", COMIC_ISSUE_REMOVE: "took an issue out of", COMIC_LETTER_REMOVE: "removed a letter:", COMIC_LETTER_KEEP: "let a reported letter stay in",
  COMIC_ORDER_REMOVE: "removed the reading order", COMIC_ORDER_OFFICIAL: "made this reading order official:", COMIC_ORDER_UNOFFICIAL: "made this reading order unofficial:", COMIC_TRADE_REMOVE: "removed the trade paperback",
  COMIC_PICK: "put on the newsstand:", COMIC_UNPICK: "took off the newsstand:", NO_PRIZE_AWARD: "gave a No-Prize for", NO_PRIZE_DECLINE: "turned down a No-Prize for",
  ATLAS_MOVE: "moved on the Atlas:", MAP_PIN_EDIT: "changed the address", MAP_PIN_DELETE: "took an address off the map:", MAP_REGION_CREATE: "put on the map:", MAP_REGION_EDIT: "changed the place", MAP_REGION_DELETE: "took a place off the map:",
  MAP_INCIDENT_CREATE: "put up a notice on the map:", MAP_INCIDENT_DELETE: "took down a notice on the map:", THREAD_PLACE: "set the scene of",
};

/** What came of a report from the phone, whatever it was about. */
const reportWords = (action: string) => {
  const end = /_REPORT_(WARN|BAN|REMOVE|DISMISS)$/.exec(action)?.[1];
  return end && { WARN: "gave a warning over", BAN: "gave a ban over", REMOVE: "took down what was reported:", DISMISS: "dismissed a report about" }[end];
};

async function log() {
  const { channel } = channelFor("log");
  if (!channel) return;
  const entries = (await getModerationLog(100, { relayedAt: null, createdAt: { gt: since() } })).reverse();
  if (entries.length === 0) return;
  await db.moderationAction.updateMany({ where: { id: { in: entries.map((e) => e.id) } }, data: { relayedAt: new Date() } });
  const lines = entries.map((e) => {
    const target = e.target ? `[${plain(clip(e.target.title, 100))}](${at(e.target.href)})` : "something since deleted";
    return `<t:${Math.floor(e.createdAt.getTime() / 1000)}:t> **${plain(e.moderator)}** ${DID[e.action] ?? reportWords(e.action) ?? e.action.toLowerCase().replace(/_/g, " ")} ${target}${e.comment ? `\n> ${clip(plain(e.comment), 300)}` : ""}`;
  });
  for (let i = 0; i < lines.length; i += 6) await channel.send({ allowedMentions: SILENT, embeds: [new EmbedBuilder().setColor(COLOR.quiet).setDescription(stack(lines.slice(i, i + 6)))] });
}

let lastFault = "";
/** For whoever looks after the forum. The same fault is only mentioned once in a row. */
export async function logFault(where: string, error: unknown) {
  console.error(`Skeets, ${where}:`, error);
  const text = `${where}: ${(error as Error)?.message ?? error}`;
  if (text === lastFault) return;
  lastFault = text;
  const { channel } = channelFor("log");
  await channel?.send({ allowedMentions: SILENT, embeds: [embed("Temporal flux detected", COLOR.red).setDescription(`Something went wrong in **${plain(where)}**.\n\`\`\`\n${clip(text.replace(/`/g, "'"), 600)}\n\`\`\`The full error is in the website’s log on Railway.`)] }).catch(() => null);
}

// ---- Players: direct messages and roles

const MAIN = ["MODERATION", "COMBAT", "THREAD", "WANTED", "BOOSTER", "PHONE", "COMIC"];

async function messages() {
  const links = await db.discordLink.findMany({ where: { alerts: { not: "OFF" }, user: { bans: { none: activeBan() } } }, include: { user: { select: { sessionVersion: true } } } });
  const listening = new Map(links.filter((l) => l.version === l.user.sessionVersion).map((l) => [l.userId, l]));
  if (listening.size === 0) return;
  const waiting = await db.notification.findMany({ where: { userId: { in: [...listening.keys()] }, relayedAt: null, readAt: null, createdAt: { gt: since() } }, orderBy: { createdAt: "asc" }, take: 50 });
  for (const n of waiting) {
    // Marked first: a message that fails is better than one that comes every minute.
    const { count: mine } = await db.notification.updateMany({ where: { id: n.id, relayedAt: null }, data: { relayedAt: new Date() } });
    const to = listening.get(n.userId)!;
    if (mine === 0 || n.createdAt < to.createdAt || (to.alerts === "MAIN" && !MAIN.includes(n.type))) continue;
    const card: MessageCreateOptions = {
      content: (voice.dm[n.type] ?? voice.dm.QUEUE)(),
      embeds: [embed(plain(n.title), n.type === "COMBAT" ? COLOR.red : COLOR.gold).setDescription(n.body ? clip(plain(n.body), 3000) : null)],
      components: n.href ? [row(link(n.href, n.type === "PHONE" ? "Open your phone" : n.type === "COMIC" ? "Take me there" : "Open the forum"))] : [],
    };
    await dm(to.discordId, card);
  }
}

/** A first message to whoever has just connected, so they know it worked and where alerts will arrive. */
async function hellos() {
  const notes = await db.discordPost.findMany({ where: { key: { startsWith: "hello:" } }, take: 20 });
  // They may have been boosting all along.
  if (notes.length > 0) lookSoon(0);
  for (const note of notes) {
    await db.discordPost.deleteMany({ where: { key: note.key } });
    const to = await db.discordLink.findUnique({ where: { discordId: note.key.slice(6) }, select: { discordId: true, user: { select: { username: true } } } });
    const role = forumRole(guild()!);
    if (to) await dm(to.discordId, { content: `${voice.linked(plain(to.user.username))}${role?.editable && harmless(role) ? ` You also get the **${plain(role.name)}** role in the server.` : ""}\n\nThis is where I will tell you about reviews, fights and your threads. Change that with \`/alerts\` in the server, and see everything else I do with \`/help\`.` });
  }
}

const retry = new Map<string, number>(); // discordId -> when to look for them again

async function roles() {
  const g = guild()!;
  const links = await db.discordLink.findMany({
    include: { user: { select: { bans: { where: activeBan(), take: 1, select: { id: true } }, characters: { where: { approved: true, isNpc: false }, select: { memberships: { select: { faction: { select: { slug: true } } } } } } } } },
  });
  const canGive = links.length > 0 && g.members.me!.permissions.has("ManageRoles");
  const everyone = canGive ? await makeForumRole(g).catch((error) => void console.error("Skeets could not make the Player role:", error.message)) : null;
  const teamRoles = new Map(canGive ? (await teamsHere(g)).map((t) => [t.slug, t.role]) : []);
  for (const l of links) {
    const { characters, bans } = l.user;
    const teams = characters.flatMap((c) => c.memberships.flatMap((m) => teamRoles.get(m.faction.slug) ?? []));
    // Being connected is enough for the first one. The teams come with an approved character.
    const wanted = new Set((bans.length > 0 ? [] : [...(everyone ? [everyone] : []), ...teams]).filter((r) => harmless(r) && r.editable).map((r) => r.id));
    const given = (Array.isArray(l.given) ? l.given : []) as string[];
    if (given.length === wanted.size && given.every((id) => wanted.has(id))) continue;
    if ((retry.get(l.discordId) ?? 0) > Date.now()) continue;
    await changeRoles(l.discordId, [...wanted].filter((id) => !given.includes(id)), given.filter((id) => !wanted.has(id)))
      .then(async () => {
        const { count } = await db.discordLink.updateMany({ where: { userId: l.userId, discordId: l.discordId }, data: { given: [...wanted] } });
        // They disconnected while this was on its way, so nobody else knows that these have to come off again.
        if (count === 0) await db.discordPost.upsert({ where: { key: `strip:${l.discordId}` }, create: { key: `strip:${l.discordId}`, state: { roles: [...wanted] } }, update: { state: { roles: [...new Set([...given, ...wanted])] }, open: true } });
      })
      .catch((error) => {
        // Not in the server, or a role was moved above Skeets. Try again later, not every minute.
        retry.set(l.discordId, Date.now() + 15 * 60_000);
        if (!(error instanceof DiscordAPIError)) throw error;
      });
  }
  for (const note of await db.discordPost.findMany({ where: { key: { startsWith: "strip:" } } })) {
    const discordId = note.key.slice(6);
    // Asked again, because the list above can be older than the note.
    const kept = (await db.discordLink.findUnique({ where: { discordId }, select: { given: true } }))?.given;
    const ids = ((note.state as { roles?: string[] }).roles ?? []).filter((id) => !(Array.isArray(kept) && kept.includes(id)));
    await changeRoles(discordId, [], ids).catch((error) => void (error instanceof DiscordAPIError || console.error(error)));
    await db.discordPost.deleteMany({ where: { key: note.key } });
  }
}

async function changeRoles(discordId: string, add: string[], remove: string[]) {
  const g = guild()!;
  const member = await memberOf(discordId);
  const live = (ids: string[]) => ids.filter((id) => g.roles.cache.get(id)?.editable);
  const has = [...member.roles.cache.keys()].filter((id) => id !== g.id);
  const next = new Set([...has.filter((id) => !live(remove).includes(id)), ...live(add)]);
  // In one request: a second one would start from the list as it was before the first, and undo it.
  if (next.size !== has.length || has.some((id) => !next.has(id))) await member.roles.set([...next], "Matches their account on the forum");
}

// ---- Events on Discord's own calendar

async function comingUp() {
  const { channel } = channelFor("news");
  if (!channel) return;
  const soon = [...guild()!.scheduledEvents.cache.values()].filter((e) => e.status === GuildScheduledEventStatus.Scheduled && e.scheduledStartTimestamp && e.scheduledStartTimestamp > Date.now() && e.scheduledStartTimestamp < Date.now() + HOUR);
  const told = await rowsFor(soon.map((e) => `event:${e.id}`));
  for (const e of soon) {
    if (told.has(`event:${e.id}`)) continue;
    const call = ping(PINGS.events);
    const message = await channel.send({ content: `${call.text}Alert: **${plain(e.name)}** begins <t:${Math.floor(e.scheduledStartTimestamp! / 1000)}:R>. ${voice.soon()}\n${e.url}`, allowedMentions: call.allowedMentions });
    await remember(`event:${e.id}`, { channelId: channel.id, messageId: message.id });
  }
}

async function tidy() {
  await db.discordCode.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.discordPost.deleteMany({ where: { open: false, updatedAt: { lt: new Date(Date.now() - 60 * DAY) }, OR: ["review:", "quiet:", "event:", "news:", "fixed:", "freed:", "fight:", "boss:", "month:", "greet:", "boost:"].map((p) => ({ key: { startsWith: p } })) } });
}

// ---- Running it all

const me = randomUUID();
const LEASE = 90_000;

/** While a new version of the site starts, two copies run side by side for a moment. Only one of them may post. */
async function holdLease() {
  const value = { holder: me, until: Date.now() + LEASE };
  const rows = await db.$queryRaw<{ key: string }[]>`
    INSERT INTO discord_state (key, value) VALUES ('lease', ${JSON.stringify(value)}::jsonb)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
    WHERE discord_state.value->>'holder' = ${me} OR (discord_state.value->>'until')::numeric < ${Date.now()}
    RETURNING key`;
  return rows.length > 0;
}
export const dropLease = () => db.$executeRaw`DELETE FROM discord_state WHERE key = 'lease' AND value->>'holder' = ${me}`;

let hourly = 0;
export const health = { lastSweep: 0 };

export async function sweep() {
  if (!guild() || !getSettings().since) return;
  if (!(await holdLease())) return void setTimeout(() => wake(0), 10_000).unref();
  const jobs = { news, fixedPoints, comicMonths, claims, wanted, immunities, feed, comics, goneThreads, fights, bossFights, skirmishes, review, overdue, log, hellos, boosters, arrivals, thanks, messages, teamRooms, rewordMenus, rewordRules, boosterPlaces, settleRoles, roles, boosterPosts, comingUp } as Record<string, () => Promise<void>>;
  if (Date.now() > hourly) {
    hourly = Date.now() + HOUR;
    Object.assign(jobs, { quietThreads, tidy });
  }
  for (const [name, job] of Object.entries(jobs)) await job().catch((error) => logFault(name, error));
  health.lastSweep = Date.now();
}

let timer: NodeJS.Timeout | undefined;
let running: Promise<void> | null = null;
let again = false;

/** Sweeps shortly, once, however many things changed at the same moment. */
export function wake(delay = 1200) {
  if (running) return void (again = true);
  timer ??= setTimeout(() => {
    timer = undefined;
    running = sweep()
      .catch((error) => console.error("Skeets could not sweep:", error))
      .finally(() => {
        running = null;
        if (again) {
          again = false;
          wake();
        }
      });
  }, delay);
}

export async function rest() {
  clearTimeout(timer);
  await running;
  await dropLease().catch(() => null);
}
