import { ChannelType, DiscordAPIError, MessageType, PermissionFlagsBits as P, RESTJSONErrorCodes as Code, Routes, SnowflakeUtil, type APIGuild, type Guild, type GuildMember, type GuildTextBasedChannel, type Role } from "discord.js";
import { activeBan } from "../ban-rules";
import { countBoosts, laterBoosts, type Known } from "../boosters/count";
import { asTier, MILESTONES, monthsBetween, periodOf, tierInfo, tierName } from "../boosters/perks";
import { settleBoosters } from "../boosters/settle";
import { readLook, readSwitches, saveLook, topTier } from "../boosters/state";
import { db } from "../db";
import { COLOR, embed, hex, link, row, type Card } from "./cards";
import { channelFor, guild, roleNamed, roomNamed, saveId, savedIds, shutOut, sight } from "./home";
import { inTurn } from "./menus";
import { dm, remember, rowsFor } from "./notes";
import { hiddenRooms, lacking, privateRules } from "./team-setup";
import { plain, stack } from "./text";

/**
 * Notices who boosts the server, and gives them their room and their thanks. Their role comes from Discord itself. What a boost is worth is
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

// ---- Their role and their room

/** Discord has a role of its own for everybody who boosts. It comes and goes by itself, and no bot may hand it out or take it away. */
const GOLD = "role:booster";
/** Skeets once made a role for each tier as well. Those are not needed any more. */
const OLD = ([1, 2, 3] as const).map((tier) => ({ key: `role:booster:${tier}`, name: `Booster ${tierName(tier)}`, color: hex(tierInfo(tier).color) }));
const LOUNGE = "channel:booster_lounge";
const LOUNGE_NAMES = ["boosters-lounge", "booster-lounge", "boosters", "booster-chat", "boosters-chat", "server-boosters", "patrons", "patrons-lounge"];

type Done = { made: string[]; found: string[]; gone: string[]; notes: string[]; gold: Role | null };
type Options = {
  /** An admin asked for it. Then he brings back a room that staff have deleted, and does not ask about hidden channels first. */
  asked?: boolean;
  /** Use this channel, whatever it is called. */
  channel?: GuildTextBasedChannel;
  /** Only put away the old roles, because nobody boosts yet. */
  tidyOnly?: boolean;
};

/** Finds or makes the room, and puts away the roles that were his. Only ever one at a time, so nothing is made twice. */
export const settlePlaces = ({ asked = false, channel, tidyOnly = false }: Options = {}): Promise<Done> =>
  inTurn(async () => {
    const g = guild()!;
    const gold = g.roles.premiumSubscriberRole;
    const done: Done = { made: [], found: [], gone: [], notes: [], gold };
    const ids = await savedIds(g);
    if (!tidyOnly) await room(g, ids, done, asked, channel);
    // Only now, so nobody is locked out of the room in between.
    if (gold) await putAway(g, ids, done);
    return done;
  });

async function room(g: Guild, ids: ReadonlyMap<string, string>, done: Done, asked: boolean, channel?: GuildTextBasedChannel) {
  const { gold } = done;
  const readers = [gold, roleNamed(g, "moderator")].filter((r): r is Role => Boolean(r));
  // The first boost a server ever gets is also what brings the role, so it can be younger than the room.
  const freshRole = Boolean(gold) && ids.get(GOLD) !== gold!.id;
  if (freshRole) await saveId(g, GOLD, "ROLE", gold!.id);
  const saved = g.channels.cache.get(ids.get(LOUNGE) ?? "") as GuildTextBasedChannel | undefined;
  const known = channel ?? saved ?? (ids.has(LOUNGE) && !asked ? undefined : (roomNamed(LOUNGE_NAMES) as GuildTextBasedChannel | null));
  if (known) {
    if (known.id !== saved?.id) {
      await saveId(g, LOUNGE, "CHANNEL", known.id);
      done.found.push(`<#${known.id}>`);
    }
    if (known.id !== saved?.id || freshRole || asked) await letIn(known, readers, done);
    return;
  }
  if (ids.has(LOUNGE) && !asked) return;
  if (hiddenRooms(g, ids.values()).length > 0 && !asked) {
    if ((await rowsFor(["asked:lounge"])).size > 0) return;
    await remember("asked:lounge");
    done.notes.push(`Boosters can have a private channel of their own. Some channels here are hidden from me, so I cannot tell whether you have one already. If you do, use \`/boosters setup\` and choose it there. If not, use \`/boosters setup\` by itself and I make one.`);
    return;
  }
  const near = roomNamed(["general", "general-chat", "chat", "lounge", "main-chat"]);
  const made = await g.channels.create({ name: LOUNGE_NAMES[0], type: ChannelType.GuildText, topic: "A quiet corner for everybody who boosts the server.", parent: near && "parentId" in near ? near.parentId : null, permissionOverwrites: privateRules(g, readers.map((r) => r.id)), reason: "Somewhere for the people who boost the server" });
  await saveId(g, LOUNGE, "CHANNEL", made.id);
  done.made.push(`<#${made.id}>, which only boosters and staff can see`);
}

/** Deletes the roles he once made for boosters. One that staff have changed since is theirs now, so he only lets go of it. */
async function putAway(g: Guild, ids: ReadonlyMap<string, string>, done: Done) {
  for (const { key, name, color } of OLD.filter((o) => ids.has(o.key))) {
    const role = g.roles.cache.get(ids.get(key)!);
    if (role && (role.managed || role.name !== name || role.colors.primaryColor !== color || role.permissions.bitfield !== BigInt(0))) done.notes.push(`I do not use the **${plain(role.name)}** role any more. Somebody has changed it since I made it, so I left it alone. Delete it if you do not need it.`);
    else if (role)
      await role.delete("Discord’s own booster role does this now").then(
        () => done.gone.push(`**${plain(name)}**`),
        (error) => {
          if (!(error instanceof DiscordAPIError)) throw error;
          done.notes.push(`I do not use the **${plain(name)}** role any more, but I may not delete it. You can, in Server Settings, Roles.`);
        },
      );
    await db.discordConfig.deleteMany({ where: { guildId: g.id, key } });
  }
}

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
  if (anybody === 0 && !(await savedIds(g).then((ids) => OLD.some((o) => ids.has(o.key))))) return;
  try {
    const done = await settlePlaces({ tidyOnly: anybody === 0 });
    const { channel } = channelFor("log");
    if (done.made.length + done.found.length + done.gone.length + done.notes.length > 0) await channel?.send({ embeds: [placesCard(done)], allowedMentions: { parse: [] } });
  } catch (error) {
    // Whatever is wrong will still be wrong in a minute.
    rested = Date.now() + 60 * 60_000;
    throw error;
  }
}

export const placesCard = ({ made, found, gone, notes, gold }: Done) =>
  embed(made.length + found.length > 0 ? "A place for our boosters" : gone.length > 0 ? "One role for our boosters" : notes.length > 0 ? "About our boosters" : "Everything is in place", notes.length ? COLOR.gold : COLOR.green).setDescription(
    [
      made.length > 0 && `I made ${and(made)}.`,
      found.length > 0 && `You already had ${and(found)}, so I use that.`,
      gone.length > 0 && `I deleted my own ${and(gone)} ${gone.length > 1 ? "roles" : "role"}.`,
      gold && made.length + found.length + gone.length > 0 && `Everybody who boosts has the <@&${gold.id}> role. Discord gives it and takes it back by itself, and it opens their channel.`,
      ...notes,
      made.length + found.length + gone.length + notes.length === 0 && (gold ? `Boosters have the <@&${gold.id}> role and a channel of their own. I changed nothing.` : "The channel for boosters is there. Discord adds a role for them with the very first boost."),
    ]
      .filter(Boolean)
      .join("\n\n"),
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
export function boostCheck(g: Guild) {
  const quiet = !g.systemChannel || g.systemChannelFlags.has("SuppressPremiumSubscriptions");
  const fix = quiet
    ? "In Server Settings, Engagement, choose a system messages channel and turn on the message for when somebody boosts. Without it I cannot tell who boosts twice."
    : canRead(g)
      ? undefined
      : `I cannot read <#${g.systemChannel!.id}>, where Discord says who boosts. In that channel’s permissions, add Skeets and turn on View Channel and Read Message History.`;
  return { ok: !fix, label: "Counting boosts", ...(fix && { fix: fix.replace(/<#\d+>/, g.systemChannel?.name ?? "") }) };
}
