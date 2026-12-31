import { ChannelType, DiscordAPIError, EmbedBuilder, PermissionFlagsBits as P, RESTJSONErrorCodes as Code, Routes, type Guild, type GuildMember, type RESTGetAPIChannelInvitesResult, type TextChannel } from "discord.js";
import type { Prisma } from "../../generated/prisma/client";
import { ApiError } from "../api";
import { activeBan } from "../ban-rules";
import { db, type Tx } from "../db";
import { award, REWARDS } from "../economy";
import { notify } from "../notify";
import { COLOR } from "./cards";
import { channelFor, everybody, getClient, getSettings, guild, PLACES, roomNamed, sight } from "./home";
import { match, type Count, type Links } from "./invite-count";
import { inTurn } from "./menus";
import { wake } from "./relay";
import { clip, plain, stack } from "./text";

/**
 * Who invited whom. Skeets notices somebody arriving, compares how often each link has been used, writes down who made the one
 * that went up, and pays them once their Discord is connected to the forum. Everybody counts once, however often they come back.
 */
const KEY = "invites";
/** Discord sometimes says who came a moment before it counts the link. */
const AGAIN = 2500;

// ---- Looking

/** The channels that have a link, once he has asked about every one of them. */
let rooms: Set<string> | null = null;
export async function linkMade(channelId: string | null, max: number | null) {
  if (channelId) rooms?.add(channelId);
  // A link for a few people can be used up and gone before the next look, so he has to know that it was there.
  if (max && sight.arrivals) await settle([], await look(guild()!));
}

const mayManage = (g: Guild) => g.members.me!.permissions.has(P.ManageGuild);
/** Without Manage Server he may still ask each channel that he manages. */
const mayAsk = (g: Guild, id: string) => g.channels.cache.get(id)?.permissionsFor(g.members.me!)?.has([P.ViewChannel, P.ManageChannels]) ?? false;

async function look(g: Guild): Promise<{ at: number; links: Links }> {
  const at = Date.now();
  const { rest } = getClient();
  const found: RESTGetAPIChannelInvitesResult = [];
  if (mayManage(g)) found.push(...((await rest.get(Routes.guildInvites(g.id))) as RESTGetAPIChannelInvitesResult));
  else {
    const all = [...g.channels.cache.values()].filter((c) => !c.isThread() && c.type !== ChannelType.GuildCategory).map((c) => c.id);
    const ask = (rooms ? [...rooms] : all).filter((id) => mayAsk(g, id));
    const having = new Set<string>();
    for (let i = 0; i < ask.length; i += 10) {
      await Promise.all(
        ask.slice(i, i + 10).map(async (id) => {
          const list = (await rest.get(Routes.channelInvites(id)).catch((error) => {
            // The channel is gone, or somebody has just shut him out of it.
            if (error instanceof DiscordAPIError) return [];
            throw error;
          })) as RESTGetAPIChannelInvitesResult;
          if (list.length > 0) having.add(id);
          found.push(...list);
        }),
      );
    }
    // A link that was made while he was asking is not on any of these lists.
    rooms = new Set([...having, ...(rooms ?? [])].filter((id) => g.channels.cache.has(id)));
  }
  const his = new Map((await db.discordInviteLink.findMany({ select: { code: true, discordId: true } })).map((l) => [l.code, l.discordId]));
  const links: Links = {};
  for (const i of found) {
    if (typeof i.uses !== "number") continue;
    links[i.code] = { uses: i.uses, max: i.max_uses, by: his.get(i.code) ?? (i.inviter && !i.inviter.bot ? i.inviter.id : null), born: Date.parse(i.created_at), dies: i.expires_at ? Date.parse(i.expires_at) : null };
  }
  return { at, links };
}

// ---- Somebody arrives

type Comer = { id: string; name: string; joined: number; asked: number };
const waiting = new Map<string, Comer>();
let working: Promise<void> | null = null;
const comer = (m: GuildMember): Comer => ({ id: m.id, name: m.user.username, joined: m.joinedTimestamp ?? Date.now(), asked: 0 });

export async function cameIn(member: GuildMember) {
  if (member.guild.id !== getSettings().guildId || member.user.bot) return;
  waiting.set(member.id, comer(member));
  await (working ??= work());
}

/** Somebody who leaves has been here, so they are not a new guest when they return. */
export async function wentAway(guildId: string, who: { id: string; username: string; bot?: boolean }) {
  if (guildId !== getSettings().guildId || who.bot) return;
  await db.discordInvite.createMany({ data: [{ memberId: who.id, name: who.username, joinedAt: new Date(0) }], skipDuplicates: true });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function work() {
  let faults = 0;
  try {
    while (waiting.size > 0) {
      const now = await look(guild()!).catch((error) => {
        if (++faults === 3) throw error;
      });
      if (!now) {
        await wait(faults * 10_000);
        continue;
      }
      const here = [...waiting.values()];
      const { done, told } = await settle(here, now);
      done.forEach((id) => waiting.delete(id));
      if (told.length > 0) await tellStaff(told).catch((error) => console.error("Skeets could not write down who joined:", error.message));
      if (told.some((t) => t.by)) wake();
      for (const c of here) if (waiting.get(c.id) === c) c.asked++;
      if (waiting.size > 0) await wait(AGAIN);
    }
  } catch (error) {
    waiting.clear();
    throw error;
  } finally {
    working = null;
  }
}

const readCount = async (tx: Tx | typeof db): Promise<Count | null> => ((await tx.discordState.findUnique({ where: { key: KEY } }))?.value as unknown as Count | undefined) ?? null;
const saveCount = (tx: Tx, count: Count) => {
  const value = count as unknown as Prisma.InputJsonValue;
  return tx.discordState.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
};

type Told = { id: string; name: string; at: number; by: string | null; code: string | null; back: boolean };

/** Decides who came with which link. While the site updates, two copies of Skeets see everybody arrive, so they take turns here. */
const settle = (comers: Comer[], now: { at: number; links: Links }) =>
  db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(20261231)::text`;
    const ids = comers.map((c) => c.id);
    const [was, rows, linked, greeted] = await Promise.all([
      readCount(tx),
      tx.discordInvite.findMany({ where: { memberId: { in: ids } } }),
      tx.discordLink.findMany({ where: { discordId: { in: ids } }, select: { discordId: true, createdAt: true } }),
      tx.discordPost.findMany({ where: { OR: ids.map((id) => ({ key: { startsWith: `greet:${id}:` } })) }, select: { key: true } }),
    ]);
    const before = new Map(rows.map((r) => [r.memberId, r]));
    // The other copy wrote this very arrival down already.
    const done = comers.filter((c) => before.get(c.id)?.joinedAt.getTime() === c.joined).map((c) => c.id);
    const knows = (c: Comer) => before.has(c.id) || linked.some((l) => l.discordId === c.id && l.createdAt.getTime() < c.joined) || greeted.some((p) => p.key.startsWith(`greet:${c.id}:`) && p.key !== `greet:${c.id}:${c.joined}`);
    // Whoever is new comes first, in case there are fewer uses than people.
    const here = comers.filter((c) => !done.includes(c.id)).map((c) => ({ ...c, back: knows(c) })).sort((a, b) => Number(a.back) - Number(b.back));
    // The first look of all has nothing to compare with.
    const { count, used } = was ? match(was, now, here.length) : { count: { ...now, spare: [] }, used: [] };
    await saveCount(tx, count);
    const told: Told[] = [];
    for (const [i, c] of here.entries()) {
      const use = used[i];
      if (!use && was && c.asked === 0) continue;
      const by = c.back || use?.by === c.id ? null : (use?.by ?? null);
      const row = { name: c.name, joinedAt: new Date(c.joined) };
      await tx.discordInvite.upsert({ where: { memberId: c.id }, create: { memberId: c.id, ...row, inviterId: by, code: use?.code ?? null }, update: row });
      told.push({ id: c.id, name: c.name, at: c.joined, by, code: use?.code ?? null, back: c.back });
      done.push(c.id);
    }
    return { done, told };
  });

async function tellStaff(told: Told[]) {
  const { channel } = channelFor("log");
  if (!channel) return;
  const lines = told.slice(0, 20).map((t) => {
    const how = t.back
      ? "is back. They have been here before, so nobody gets coins for them."
      : t.by
        ? `joined with a link from <@${t.by}>.`
        : t.code
          ? `joined with the link \`${t.code}\`, which nobody can be thanked for.`
          : "joined. I could not tell with which link.";
    return `<t:${Math.floor(t.at / 1000)}:t> **${plain(t.name)}** ${how}`;
  });
  if (told.length > lines.length) lines.push(`And ${told.length - lines.length} more.`);
  await channel.send({ allowedMentions: { parse: [] }, embeds: [new EmbedBuilder().setColor(COLOR.quiet).setDescription(clip(stack(lines), 4000))] });
}

let caughtUp = false;
/** Once each time he wakes up: whoever came while he was away, and what the links say now. */
export async function arrivals() {
  if (caughtUp || !sight.arrivals) return;
  const g = guild()!;
  const was = await readCount(db);
  if (was) for (const m of await everybody(g)) if (!m.user.bot && (m.joinedTimestamp ?? 0) > was.at && !waiting.has(m.id)) waiting.set(m.id, comer(m));
  if (waiting.size > 0) await (working ??= work());
  else await settle([], await look(g));
  caughtUp = true;
}

// ---- Thanks

/** Pays whoever has connected their Discord. For everybody else it waits until they do. */
export async function thanks() {
  const owed = (await db.discordInvite.groupBy({ by: ["inviterId"], where: { inviterId: { not: null }, paidAt: null } })).map((o) => o.inviterId!);
  if (owed.length === 0) return;
  const links = new Map((await db.discordLink.findMany({ where: { discordId: { in: owed }, user: { bans: { none: activeBan() } } }, select: { discordId: true, userId: true } })).map((l) => [l.discordId, l.userId]));
  if (links.size === 0) return;
  const guests = new Map<string, string[]>();
  for (const i of await db.discordInvite.findMany({ where: { inviterId: { in: [...links.keys()] }, paidAt: null }, orderBy: { createdAt: "asc" }, take: 200 })) {
    const userId = links.get(i.inviterId!)!;
    // The key is the guest, so nobody is ever paid for twice.
    const paid = await award(userId, REWARDS.invited, `Invited ${i.name} to the Discord server`, `invite:${i.memberId}`);
    await db.discordInvite.update({ where: { memberId: i.memberId }, data: { paidAt: new Date(), coins: REWARDS.invited } });
    if (paid) guests.set(userId, [...(guests.get(userId) ?? []), i.name]);
  }
  for (const [userId, names] of guests)
    await notify(userId, { type: "COINS", title: `${names.length * REWARDS.invited} coins for ${names.length === 1 ? "your invite" : "your invites"}`, body: names.length === 1 ? `${names[0]} joined our Discord server with your link.` : `${names.length} people joined our Discord server with your link: ${clip(names.join(", "), 300)}.` });
}

// ---- A link of your own

/** The channel new people land in: the welcome, the rules, or whichever comes first that they can see. */
function door(g: Guild): TextChannel | null {
  const me = g.members.me!;
  const rooms = [...g.channels.cache.values()].filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement).sort((a, b) => a.rawPosition - b.rawPosition);
  const open = [roomNamed(PLACES.welcome.names), roomNamed(PLACES.rules.names), g.rulesChannel, channelFor("welcome").channel, g.systemChannel, ...rooms].filter((c) => c?.permissionsFor(me)?.has([P.ViewChannel, P.CreateInstantInvite])) as TextChannel[];
  return open.find((c) => c.permissionsFor(g.roles.everyone).has(P.ViewChannel)) ?? open[0] ?? null;
}

/** What he still needs for all this, in words for staff, or nothing. */
export const invitesNeed = (g: Guild) =>
  !g.members.me!.permissions.any([P.ManageGuild, P.ManageChannels]) ? "Give the Skeets role the Manage Channels permission, so that he can see how often each invite link is used." : !door(g) ? "Give the Skeets role the Create Invite permission, so that he can make invite links with `/invite link`." : undefined;

/** Somebody's own link, made the first time they ask and again if staff have deleted it. */
export const linkFor = (who: { id: string; username: string }): Promise<string> =>
  inTurn(async () => {
    const g = guild()!;
    const has = await db.discordInviteLink.findUnique({ where: { discordId: who.id } });
    if (has && (await works(has.code))) return has.code;
    const room = door(g);
    if (!room) throw new ApiError(409, "I am not allowed to make invite links here. Tell a moderator to give the Skeets role the Create Invite permission. Until then, a link from Discord’s own Invite button counts just the same.");
    const { code } = await room.createInvite({ maxAge: 0, maxUses: 0, unique: true, reason: `The invite link of ${who.username}` });
    rooms?.add(room.id);
    await db.discordInviteLink.upsert({ where: { discordId: who.id }, create: { discordId: who.id, code }, update: { code, createdAt: new Date() } });
    return code;
  });

const works = (code: string) =>
  getClient()
    .rest.get(Routes.invite(code))
    .then(
      () => true,
      (error) => {
        if (error instanceof DiscordAPIError && (error.code === Code.UnknownInvite || error.status === 404)) return false;
        throw error;
      },
    );
