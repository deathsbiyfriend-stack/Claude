import { ChannelType, DiscordAPIError, MessageType, PermissionFlagsBits as P, RESTJSONErrorCodes as Code, Routes, SnowflakeUtil, type APIGuild, type Guild, type GuildMember, type GuildTextBasedChannel, type Role } from "discord.js";
import { activeBan } from "../ban-rules";
import { countBoosts, laterBoosts, type Known } from "../boosters/count";
import { asTier, MILESTONES, monthsBetween, periodOf, tierInfo, tierName } from "../boosters/perks";
import { settleBoosters } from "../boosters/settle";
import { readLook, readSwitches, saveLook, topTier } from "../boosters/state";
import { db } from "../db";
import { COLOR, embed, hex, link, row, type Card } from "./cards";
import { channelFor, forumRole, guild, roleNamed, roomNamed, saveId, savedIds, shutOut, sight, teamsHere } from "./home";
import { inTurn } from "./menus";
import { dm, remember, rowsFor } from "./notes";
import { hiddenRooms, lacking, privateRules } from "./team-setup";
import { plain, stack } from "./text";

/**
 * Notices who boosts the server, and gives them their role, their room and their thanks. What a boost is worth is
 * decided in lib/boosters. This file only looks, writes down what it saw, and does the Discord half of it.
 */
const EVERY = 30 * 60_000;
const DAY = 24 * 60 * 60_000;

let due = 0;
let boosting: Set<string> | null = null;

/** Look again shortly, because something about boosts has changed. The wait lets Discord finish its own sums first. */
export const lookSoon = (wait = 8_000) => void (due = Math.min(due, Date.now() + wait));

/** Whether what Discord just said about a member is news. Most of the time it is only a new role or a new name. */
export const isNews = (id: string, since: number | null) => boosting !== null && boosting.has(id) !== Boolean(since);

// ---- Looking

type Seen = { discordId: string; name: string; since: number };
const seen = (m: GuildMember): Seen[] => (m.premiumSinceTimestamp ? [{ discordId: m.id, name: m.user.username, since: m.premiumSinceTimestamp }] : []);

/** Everybody who boosts. Without permission to see the whole server, only those Skeets has a reason to ask about. */
async function whoBoosts(g: Guild, known: Known[]): Promise<Seen[]> {
  if (sight.arrivals) {
    const found: Seen[] = [];
    let after: string | undefined;
    for (;;) {
      const page = await g.members.list({ limit: 1000, after, cache: false });
      // He is in the server himself, so an empty list is a mistake and not an answer.
      if (page.size === 0 && !after) throw new Error("the list of members came back empty");
      for (const m of page.values()) found.push(...seen(m));
      if (page.size < 1000) return found;
      after = page.lastKey();
    }
  }
  const links = await db.discordLink.findMany({ select: { discordId: true } });
  const found: Seen[] = [];
  for (const user of new Set([...links, ...known].map((l) => l.discordId))) {
    const member = await g.members.fetch({ user, force: true, cache: false }).catch((error) => {
      if (error instanceof DiscordAPIError && error.code === Code.UnknownMember) return null;
      throw error;
    });
    if (member) found.push(...seen(member));
  }
  return found;
}

const BOOST: MessageType[] = [MessageType.GuildBoost, MessageType.GuildBoostTier1, MessageType.GuildBoostTier2, MessageType.GuildBoostTier3];
/** Ids on Discord are numbers in the order things were made, but too long for a real number. */
const newer = (a: string, b: string) => (a.length === b.length ? a > b : a.length > b.length);
const canRead = (g: Guild) => Boolean(g.systemChannel?.permissionsFor(g.members.me!).has([P.ViewChannel, P.ReadMessageHistory]));

/** What Discord posted about boosts since the last look, and the newest message there. The first time, he reads back a good way. */
async function boostMessages(g: Guild, after: string | null) {
  const found: { author: string; at: number; boosts: number }[] = [];
  let newest = after;
  let oldest: string | undefined;
  // What cannot be read now is never counted later, because by then somebody may have put the numbers right by hand.
  if (!canRead(g)) return { found, newest: SnowflakeUtil.generate({ timestamp: Date.now() }).toString() };
  for (let pages = 0; pages < 10; pages++) {
    const page = await g.systemChannel!.messages.fetch({ limit: 100, cache: false, ...(after ? { after: newest! } : oldest && { before: oldest }) });
    for (const m of page.values()) {
      if (!newest || newer(m.id, newest)) newest = m.id;
      if (!oldest || newer(oldest, m.id)) oldest = m.id;
      // Several boosts at once come as one message that only says how many.
      if (BOOST.includes(m.type)) found.push({ author: m.author.id, at: m.createdTimestamp, boosts: Number.parseInt(m.content, 10) || 1 });
    }
    if (page.size < 100) break;
  }
  return { found, newest };
}

/** Every half hour, and soon after anything changes. When Discord cannot be asked, nothing is touched until it can. */
export async function boosters() {
  const g = guild()!;
  if (Date.now() < due || !g.available) return;
  due = Date.now() + EVERY;
  const last = await readLook();
  const before = await db.booster.findMany({ where: { boosts: { gt: 0 }, since: { not: null } } });
  const known = before.map((b) => ({ discordId: b.discordId, since: b.since!.getTime(), boosts: b.boosts }));
  const at = new Date();
  let now: Seen[], messages: Awaited<ReturnType<typeof boostMessages>>, total: number;
  try {
    messages = await boostMessages(g, last.lastMessage);
    now = await whoBoosts(g, known);
    total = ((await g.client.rest.get(Routes.guild(g.id))) as APIGuild).premium_subscription_count ?? 0;
  } catch (error) {
    lookSoon(60_000);
    return console.warn(`Skeets could not see who boosts, so nothing changed. He tries again in a minute: ${(error as Error).message}`);
  }

  const { boosts, loose } = countBoosts({ at: at.getTime(), before: known, now, total, more: laterBoosts(messages.found, now), whole: sight.arrivals, wasOver: last.loose < 0 });
  const was = new Map(before.map((b) => [b.discordId, b]));
  for (const { discordId, name, since } of now) {
    const old = was.get(discordId);
    was.delete(discordId);
    const next = { name, since: new Date(since), boosts: boosts.get(discordId)! };
    if (old && old.name === name && old.since!.getTime() === since && old.boosts === next.boosts) continue;
    await db.booster.upsert({ where: { discordId }, create: { discordId, ...next }, update: next });
  }
  if (was.size > 0) await db.booster.updateMany({ where: { discordId: { in: [...was.keys()] } }, data: { boosts: 0, since: null } });
  await saveLook({ at: at.toISOString(), total, loose, whole: sight.arrivals, lastMessage: messages.newest });
  boosting = new Set(now.map((m) => m.discordId));
  await settleBoosters();
}

// ---- Roles

const roleKey = (tier: number) => `role:booster:${tier}`;
const roleWord = (tier: number) => `Booster ${tierName(tier)}`;
const LOUNGE = "channel:booster_lounge";
const LOUNGE_NAMES = ["boosters-lounge", "booster-lounge", "boosters", "booster-chat", "boosters-chat", "server-boosters", "patrons", "patrons-lounge"];

const tierRole = (g: Guild, tier: number, ids: ReadonlyMap<string, string>) => g.roles.cache.get(ids.get(roleKey(tier)) ?? "") ?? roleNamed(g, roleWord(tier));
/** The role for each tier, as far as the server has them. */
export async function tierRoles(g: Guild): Promise<Map<number, [Role]>> {
  const ids = await savedIds(g);
  return new Map([1, 2, 3].flatMap((tier) => (tierRole(g, tier, ids) ? [[tier, [tierRole(g, tier, ids)!]] as const] : [])));
}

/** Discord colors a name by the highest role that has one. These go right above the teams, and never above anybody's staff role. */
async function raise(g: Guild, golden: Role[]) {
  const top = g.members.me!.roles.highest;
  const under = [...g.roles.cache.values()].filter((r) => r.id !== g.id && r.comparePositionTo(top) < 0).sort((a, b) => a.comparePositionTo(b));
  const common = new Set([...(await teamsHere(g)).map((t) => t.role?.id), forumRole(g)?.id]);
  const rest = under.filter((r) => !golden.includes(r));
  const spot = rest.findLastIndex((r) => common.has(r.id)) + 1;
  const order = [...rest.slice(0, spot), ...golden, ...rest.slice(spot)];
  if (spot === 0 || order.every((r, i) => r === under[i])) return;
  await g.roles.setPositions(order.map((r, i) => ({ role: r.id, position: i + 1 }))).catch((error) => console.error("Skeets could not move the booster roles:", error.message));
}

type Done = { made: string[]; found: string[]; notes: string[] };
type Options = {
  /** Every tier on offer, not only the ones somebody has. */
  all?: boolean;
  /** Bring back what staff have deleted. */
  remake?: boolean;
  /** Use this channel, whatever it is called. */
  channel?: GuildTextBasedChannel;
};

/** Finds or makes the roles and the room. Only ever one at a time, so nothing is made twice. */
export const settlePlaces = ({ all = false, remake = false, channel }: Options = {}): Promise<Done> =>
  inTurn(async () => {
    const g = guild()!;
    const done: Done = { made: [], found: [], notes: [] };
    const ids = await savedIds(g);
    const [switches, held] = await Promise.all([readSwitches(), db.user.findMany({ where: { boosterTier: { gt: 0 }, discord: { isNot: null } }, distinct: ["boosterTier"], select: { boosterTier: true } })]);
    const top = topTier(switches);
    const wanted = all ? [1, 2, 3].filter((t) => t <= top) : held.map((u) => u.boosterTier).sort();
    const fresh: Role[] = [];
    for (const tier of wanted) {
      const saved = g.roles.cache.get(ids.get(roleKey(tier)) ?? "");
      if (saved || (ids.has(roleKey(tier)) && !remake)) continue;
      const found = roleNamed(g, roleWord(tier));
      const role = found ?? (await g.roles.create({ name: roleWord(tier), permissions: [], mentionable: false, hoist: false, colors: { primaryColor: hex(tierInfo(tier).color) }, reason: "For players who boost the server" }));
      await saveId(g, roleKey(tier), "ROLE", role.id);
      done[found ? "found" : "made"].push(`the **${plain(role.name)}** role`);
      fresh.push(role);
    }
    if (fresh.length > 0) await raise(g, [...(await tierRoles(g)).values()].flat());

    // The room. Discord gives everybody who boosts a role of its own, so people without a forum account get in as well.
    const readers = [g.roles.premiumSubscriberRole, ...[...(await tierRoles(g)).values()].flat(), roleNamed(g, "moderator")].filter((r): r is Role => Boolean(r));
    const saved = g.channels.cache.get(ids.get(LOUNGE) ?? "") as GuildTextBasedChannel | undefined;
    const known = channel ?? saved ?? (ids.has(LOUNGE) && !remake ? undefined : (roomNamed(LOUNGE_NAMES) as GuildTextBasedChannel | null));
    if (known) {
      if (known.id !== saved?.id) {
        await saveId(g, LOUNGE, "CHANNEL", known.id);
        done.found.push(`<#${known.id}>`);
      }
      if (known.id !== saved?.id || fresh.length > 0) await letIn(known, readers, done);
      return done;
    }
    if (ids.has(LOUNGE) && !remake) return done;
    const hidden = hiddenRooms(g, ids.values());
    if (hidden.length > 0 && !all) {
      if (!(await rowsFor(["asked:lounge"])).size) {
        await remember("asked:lounge");
        done.notes.push(`Boosters can have a private channel of their own. Some channels here are hidden from me, so I cannot tell whether you have one already. If you do, use \`/boosters setup\` and choose it there. If not, use \`/boosters setup\` by itself and I make one.`);
      }
      return done;
    }
    const near = roomNamed(["general", "general-chat", "chat", "lounge", "main-chat"]);
    const room = await g.channels.create({ name: LOUNGE_NAMES[0], type: ChannelType.GuildText, topic: "A quiet corner for everybody who boosts the server.", parent: near && "parentId" in near ? near.parentId : null, permissionOverwrites: privateRules(g, readers.map((r) => r.id)), reason: "Somewhere for the people who boost the server" });
    await saveId(g, LOUNGE, "CHANNEL", room.id);
    done.made.push(`<#${room.id}>, which only boosters and staff can see`);
    return done;
  });

/** Lets them into a channel the server already had, and leaves everything else about it alone. */
async function letIn(channel: GuildTextBasedChannel, readers: Role[], done: Done) {
  if (!("permissionOverwrites" in channel)) return;
  for (const role of readers) {
    if (channel.permissionsFor(role).has([P.ViewChannel, P.SendMessages])) continue;
    await channel.permissionOverwrites.edit(role, { ViewChannel: true, ReadMessageHistory: true, SendMessages: true }, { reason: "This channel is for people who boost the server" }).catch((error) => {
      if (!(error instanceof DiscordAPIError)) throw error;
      done.notes.push(`I could not let the ${plain(role.name)} role into <#${channel.id}>. Add me to that channel and turn on View Channel, then try again.`);
    });
  }
}

let rested = 0;
/** By himself, he only starts once somebody boosts, and he tells staff what he made. */
export async function boosterPlaces() {
  const g = guild()!;
  if (!g.available || Date.now() < rested || lacking(g).length > 0) return;
  const anybody = (await db.booster.count({ where: { boosts: { gt: 0 } } })) + (await db.user.count({ where: { boosterTier: { gt: 0 }, discord: { isNot: null } } }));
  if (anybody === 0) return;
  try {
    const done = await settlePlaces();
    const { channel } = channelFor("log");
    if (done.made.length + done.found.length + done.notes.length > 0) await channel?.send({ embeds: [placesCard(done)], allowedMentions: { parse: [] } });
  } catch (error) {
    // Whatever is wrong will still be wrong in a minute.
    rested = Date.now() + 60 * 60_000;
    throw error;
  }
}

export const placesCard = ({ made, found, notes }: Done) =>
  embed(made.length + found.length > 0 ? "A place for our boosters" : notes.length > 0 ? "One question about boosters" : "Everything is in place", notes.length ? COLOR.gold : COLOR.green).setDescription(
    [made.length > 0 && `I made ${and(made)}.`, found.length > 0 && `You already had ${and(found)}, so I use ${found.length > 1 ? "those" : "that"}.`, ...notes, made.length + found.length + notes.length === 0 && "The roles and the channel for boosters are all there. I changed nothing."].filter(Boolean).join("\n\n"),
  );
const and = (list: string[]) => new Intl.ListFormat("en-US", { type: "conjunction" }).format(list);

/** Where boosters talk, if Skeets may write there. */
async function lounge() {
  const g = guild()!;
  const id = (await savedIds(g)).get(LOUNGE);
  const channel = id ? (g.channels.cache.get(id) as GuildTextBasedChannel | undefined) : undefined;
  return channel && !shutOut(channel) ? channel : null;
}

// ---- Words

export type Backer = { discordId: string; name: string | null; tier: number; since: Date };
/** Everybody who boosts, with or without a forum account. The highest tier first, then whoever has done it longest. */
export async function backers(): Promise<Backer[]> {
  const [rows, switches] = await Promise.all([db.booster.findMany({ where: { boosts: { gt: 0 }, since: { not: null } } }), readSwitches()]);
  const links = await db.discordLink.findMany({ where: { discordId: { in: rows.map((r) => r.discordId) } }, select: { discordId: true, user: { select: { username: true, boosterSince: true, bans: { where: activeBan(), take: 1, select: { id: true } } } } } });
  const player = new Map(links.map((l) => [l.discordId, l.user]));
  return rows
    .filter((r) => !player.get(r.discordId)?.bans.length)
    .map((r) => ({ discordId: r.discordId, name: player.get(r.discordId)?.username ?? null, tier: Math.min(asTier(r.boosts), topTier(switches)), since: player.get(r.discordId)?.boosterSince ?? r.since! }))
    .sort((a, b) => b.tier - a.tier || a.since.getTime() - b.since.getTime());
}

const buttons = () => row(link("/boost", "What boosting brings"), link("/patrons", "See every patron"));

/** One line for each, under the name of their tier. */
export function patronsCard(list: Backer[]): Card {
  const now = new Date();
  const lines = [3, 2, 1].flatMap((tier) => {
    const here = list.filter((b) => b.tier === tier);
    return here.length ? [`\n**${tierName(tier)}**`, ...here.map((b) => `<@${b.discordId}>${b.name ? `, **${plain(b.name)}** on the forum` : ""}, ${lasted(monthsBetween(b.since, now))}`)] : [];
  });
  return { embeds: [embed(list.length ? "The patrons of this timeline" : "Nobody boosts the server yet").setDescription(list.length ? stack(lines).trim() : "The first name on this list will be hard to beat.")], components: [buttons()] };
}
const lasted = (months: number) => (months === 0 ? "new this month" : months === 1 ? "one month" : `${months} months`);

/** The monthly thank-you. It names everybody and pings nobody. */
export function thanksCard(list: Backer[]): Card {
  const lines = [3, 2, 1].flatMap((tier) => {
    const here = list.filter((b) => b.tier === tier).map((b) => `<@${b.discordId}>`);
    // Ten to a line, so that a long list can be cut between two lines and never inside a name.
    return here.length ? [`\n**${tierName(tier)}**`, ...Array.from({ length: Math.ceil(here.length / 10) }, (_, i) => here.slice(i * 10, i * 10 + 10).join(" "))] : [];
  });
  return {
    embeds: [embed("Thank you to our boosters").setDescription(`These people keep this server bright. I have calculated the odds of us managing without them, and I prefer not to say.\n${stack(lines, 3600)}`)],
    components: [buttons()],
  };
}

/** Posts the thank-you where news goes. Returns why not, or null when it worked. */
export async function giveThanks(): Promise<string | null> {
  const { channel, problem } = channelFor("news");
  if (!channel) return problem;
  const list = await backers();
  if (list.length === 0) return "Nobody boosts the server right now, so there is nobody to thank yet.";
  // Marked first, so that nothing can make it come twice.
  await remember(`thanks:${periodOf(new Date())}`, { channelId: channel.id });
  await channel.send({ ...thanksCard(list), allowedMentions: { parse: [] } });
  return null;
}

/** The thank-you on the first of the month, a word on a big day, and how to connect for somebody who only just started. */
export async function boosterPosts() {
  const now = new Date();
  // Only while what he knows is fresh.
  const { at } = await readLook();
  if (!at || now.getTime() - new Date(at).getTime() > 2 * EVERY) return;
  const list = await backers();
  if (list.length === 0) return;
  if (now.getUTCDate() <= 2 && channelFor("news").channel && !(await rowsFor([`thanks:${periodOf(now)}`])).size) await giveThanks();

  const yesterday = new Date(now.getTime() - 2 * DAY);
  const days = list.flatMap((b) => MILESTONES.filter((m) => monthsBetween(b.since, now) >= m.months && monthsBetween(b.since, yesterday) < m.months).map((m) => ({ ...b, ...m, key: `boost:day:${b.discordId}:${b.since.getTime()}:${m.months}` })));
  const fresh = list.filter((b) => !b.name && b.since > yesterday).map((b) => ({ ...b, key: `boost:hello:${b.discordId}:${b.since.getTime()}` }));
  const told = await rowsFor([...days, ...fresh].map((d) => d.key));
  for (const d of days) {
    const channel = (await lounge()) ?? channelFor("news").channel;
    if (told.has(d.key) || !channel) continue;
    await remember(d.key, { channelId: channel.id });
    await channel.send({ content: `<@${d.discordId}> has boosted this server for ${d.words}, without a break. ${d.name ? "A nameplate for your cards is waiting on the forum, and it is yours to keep." : "Connect your forum account with `/link`, and a nameplate for your cards comes with it."}`, allowedMentions: { parse: [], users: [d.discordId] } });
  }
  for (const b of fresh) {
    if (told.has(b.key)) continue;
    await remember(b.key);
    await dm(b.discordId, { content: `Thank you for boosting **${plain(guild()!.name)}**.\n\nOur forum has something for you in return: gold pieces for your characters’ cards, more room for characters, coins every month and more. Type \`/link\` in the server to connect your forum account, and it all turns on by itself.`, components: [buttons()] });
  }
}

/** Whether Skeets can count the boosts, for the admin page. */
export function boostChecks(g: Guild, wrongWith: (role: Role) => string | null, golden: Role[]) {
  const quiet = !g.systemChannel || g.systemChannelFlags.has("SuppressPremiumSubscriptions");
  const fix = quiet
    ? "In Server Settings, Engagement, choose a system messages channel and turn on the message for when somebody boosts. Without it I cannot tell who boosts twice."
    : canRead(g)
      ? undefined
      : `I cannot read <#${g.systemChannel!.id}>, where Discord says who boosts. In that channel’s permissions, add Skeets and turn on View Channel and Read Message History.`;
  const bad = golden.flatMap((r) => (wrongWith(r) ? [`${r.name} ${wrongWith(r)}`] : []));
  return [
    { ok: !fix, label: "Counting boosts", ...(fix && { fix: fix.replace(/<#\d+>/, g.systemChannel?.name ?? "") }) },
    ...(golden.length ? [{ ok: bad.length === 0, label: "Booster roles", ...(bad.length && { fix: bad.join("\n") }) }] : []),
  ];
}
