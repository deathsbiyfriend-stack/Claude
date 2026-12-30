import { ChannelType, DiscordAPIError, PermissionFlagsBits as P, PermissionsBitField, RESTJSONErrorCodes as Code, type Client, type Guild, type GuildTextBasedChannel, type Role } from "discord.js";
import { db } from "../db";
import { boostCheck } from "./boosters";
import type { Card } from "./cards";
import type { Check, Report } from "./handle";
import { isGamingPing, isPartnerPing, plainName } from "./names";
import { lacking, PICKER_ROOM, teamRole, type Team } from "./team-setup";

/** Where Skeets posts. Channels are found by name, whatever font or emoji it is dressed in, or chosen with /setup channels. */
export const USES = {
  news: { names: ["news", "announcements"], label: "Announcements", private: false },
  claims: { names: ["claims"], label: "Who was claimed and who is free", private: false },
  feed: { names: ["forum-feed", "new-stories"], label: "New threads", private: false },
  fights: { names: ["fight-talk", "fights"], label: "Fight scoreboards", private: false },
  welcome: { names: ["arrivals", "new-members", "general"], label: "Greeting new members", private: false },
  review: { names: ["review-queue", "moderation-queue"], label: "The review queue", private: true },
  log: { names: ["skeets-log", "skeets-audit", "mod-log"], label: "Staff log and errors", private: true },
  // A server does fine without these two, so nobody is told off for not having them.
  wanted: { names: ["wanted", "wanted-list", "wanted-characters"], label: "The wanted list", private: false, optional: true },
  registry: { names: ["immunity-registry", "registry"], label: "The immunity registry", private: false, optional: true },
} satisfies Record<string, { names: string[]; label: string; private: boolean; optional?: boolean }>;
export type Use = keyof typeof USES;

/** Where messages that stay put belong, for /setup everything. A server without a guide channel gets the guide under its welcome. */
export const PLACES = {
  welcome: { names: ["welcome"], label: "The welcome message" },
  rules: { names: ["rules", "server-rules"], label: "The rules" },
  guide: { names: ["how-it-works", "guide", "server-guide", "start-here", "welcome"], label: "The guide" },
  roles: { names: ["pick-your-roles", "roles", "self-roles", PICKER_ROOM], label: "The role menus" },
} as const;
export type Place = keyof typeof PLACES;
export type Spot = { channelId: string; messageId: string };

export const PINGS = { events: "event-pings", free: "free-character-pings", fights: "fight-pings" } as const;

export type Settings = {
  guildId: string | null;
  /** Nothing older than the day Skeets arrived is ever announced. */
  since: string | null;
  channels: Partial<Record<Use, string>>;
  newsPing: "nobody" | "here" | "events" | "players";
  keepOpen: string[];
  wiki: Record<string, string>;
  /** What staff wrote with /welcome edit. An empty greeting means nobody is greeted. */
  greeting: string | null;
  welcome: string | null;
  welcomeAt: Spot | null;
  /** What staff wrote with /setup rules, or null for the ones Skeets came with. */
  rules: string | null;
  rulesAt: Spot | null;
  guideAt: Spot | null;
  /** The pictures and buttons for choosing roles, so posting them again replaces them. */
  panels: { channelId: string; messageIds: string[]; /** A mark of the words on them: see rewordMenus. */ said?: string } | null;
  zone: string;
  /** Private channels staff have said are not a team's, and the teams Skeets last asked them about. */
  teams: { known: string[]; asked: string };
};

let client: Client | null = null;
let settings: Settings = { guildId: null, since: null, channels: {}, newsPing: "nobody", keepOpen: [], wiki: {}, greeting: null, welcome: null, welcomeAt: null, rules: null, rulesAt: null, guideAt: null, panels: null, zone: "America/New_York", teams: { known: [], asked: "" } };

export const getClient = () => client!;
export const getSettings = () => settings;

export async function openHome(c: Client) {
  client = c;
  const row = await db.discordState.findUnique({ where: { key: "settings" } });
  settings = { ...settings, ...(row?.value as Partial<Settings> | undefined) };
}

export async function saveSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  await db.discordState.upsert({ where: { key: "settings" }, create: { key: "settings", value: settings }, update: { value: settings } });
}

/** The one server Skeets works for. Anyone who has his address could add him to theirs, and gets nothing. */
export const guild = (): Guild | null => (client && settings.guildId ? (client.guilds.cache.get(settings.guildId) ?? null) : null);

export const roleNamed = (g: Guild, name: string): Role | null => g.roles.cache.find((r) => r.id !== g.id && !r.managed && plainName(r.name) === plainName(name)) ?? null;

const handMade = (g: Guild, name: string, fits: (name: string) => boolean): Role | null => roleNamed(g, name) ?? g.roles.cache.find((r) => r.id !== g.id && !r.managed && fits(r.name)) ?? null;
/** The role for people who want to be called when somebody plays a game. */
export const gamingRole = (g: Guild) => handMade(g, "Gaming Ping", isGamingPing);
/** The role for people who want to hear about new partner servers. */
export const partnerRole = (g: Guild) => handMade(g, "Partnerships", isPartnerPing);

/** The role for everyone whose Discord is connected to the forum. A server can call it either of these. */
export const FORUM_ROLES = ["Player", "Forum User"] as const;
export const forumRole = (g: Guild) => FORUM_ROLES.map((name) => roleNamed(g, name)).find(Boolean) ?? null;

export type TeamWithRole = Team & { role: Role | null };
/** What Skeets has written down about this server: which role, channel or message is which. */
export const savedIds = async (g: Guild) => new Map((await db.discordConfig.findMany({ where: { guildId: g.id }, select: { key: true, discordId: true } })).map((c) => [c.key, c.discordId]));
export const saveId = (g: Guild, key: string, kind: string, discordId: string) => {
  const what = { kind, discordId, lastCheckedAt: new Date() };
  return db.discordConfig.upsert({ where: { guildId_key: { guildId: g.id, key } }, create: { guildId: g.id, key, ...what }, update: what });
};
/** Every team on the forum with its role here, whatever staff have renamed that role to. */
export async function teamsHere(g: Guild): Promise<TeamWithRole[]> {
  const [teams, ids] = await Promise.all([db.faction.findMany({ orderBy: { name: "asc" }, select: { slug: true, name: true, color: true, motto: true } }), savedIds(g)]);
  return teams.map((t) => ({ ...t, role: teamRole(g, t, ids, new Set(ids.values())) ?? null }));
}

const POWERS = [P.Administrator, P.ManageGuild, P.ManageRoles, P.ManageChannels, P.ManageWebhooks, P.ManageMessages, P.ManageThreads, P.ManageNicknames, P.KickMembers, P.BanMembers, P.ModerateMembers, P.ViewAuditLog, P.MentionEveryone];

/** A role Skeets is willing to hand out: one below his own that carries no power over anyone. */
export const harmless = (role: Role) => !role.managed && !role.permissions.any(POWERS, false);

const NEEDS = [P.ViewChannel, P.SendMessages, P.EmbedLinks] as const;
const NAMES = new Map<bigint, string>([[P.ViewChannel, "View Channel"], [P.SendMessages, "Send Messages"], [P.EmbedLinks, "Embed Links"]]);

/** What Skeets still needs before he can post in a channel, or null. */
export function shutOut(channel: GuildTextBasedChannel): string | null {
  const mine = channel.permissionsFor(channel.guild.members.me!);
  const missing = NEEDS.filter((n) => !mine?.has(n)).map((n) => NAMES.get(n));
  return missing.length > 0 ? `In that channel’s permissions, add Skeets and turn on ${missing.join(", ")}.` : null;
}

type Found = { channel: GuildTextBasedChannel | null; found: string | null; problem: string | null };

/** The first of these names that is a channel people can write in, or null. */
export function roomNamed(names: readonly string[], ...types: ChannelType[]) {
  const rooms = [...(guild()?.channels.cache.values() ?? [])].filter((c) => (types.length ? types : [ChannelType.GuildText, ChannelType.GuildAnnouncement]).includes(c.type));
  return names.map((n) => rooms.find((c) => plainName(c.name) === n)).find(Boolean) ?? null;
}

export function channelFor(use: Use): Found {
  const g = guild();
  const { names, private: secret } = USES[use];
  if (!g) return { channel: null, found: null, problem: "Skeets is not in a server yet." };
  const chosen = settings.channels[use];
  const picked = chosen ? g.channels.cache.get(chosen) : null;
  const channel = ((picked?.type === ChannelType.GuildText || picked?.type === ChannelType.GuildAnnouncement ? picked : null) ?? roomNamed(names)) as GuildTextBasedChannel | null;
  if (!channel) return { channel: null, found: null, problem: `Make a channel called ${names[0]}, or pick one with \`/setup channels\`.` };
  const shut = shutOut(channel);
  if (shut) return { channel: null, found: channel.name, problem: shut };
  // Unread work and staff decisions must never be posted where players can see them.
  if (secret && channel.permissionsFor(g.roles.everyone).has(P.ViewChannel)) return { channel: null, found: channel.name, problem: "Everyone can see this channel, so Skeets will not post staff business there. Make it private." };
  return { channel, found: channel.name, problem: null };
}

const isGone = (error: unknown) => error instanceof DiscordAPIError && (error.code === Code.UnknownMessage || error.code === Code.UnknownChannel);

/** Changes a message Skeets sent earlier. False when somebody has deleted it. */
export async function edit(post: { channelId: string | null; messageId: string | null }, card: Card) {
  const channel = post.channelId && (guild()?.channels.cache.get(post.channelId) as GuildTextBasedChannel | undefined);
  if (!channel || !post.messageId) return false;
  try {
    await channel.messages.edit(post.messageId, { allowedMentions: { parse: [] }, ...card });
    return true;
  } catch (error) {
    if (isGone(error)) return false;
    throw error;
  }
}

/** Asks Discord every time. Without permission to watch everyone in the server, a remembered member goes out of date. */
export const memberOf = (discordId: string) => guild()!.members.fetch({ user: discordId, force: true });

/** The text that pings a role, and the permission to do it for that role alone. Empty when the server has no such role. */
export function ping(name: string) {
  const g = guild();
  const role = g && (name === FORUM_ROLES[0] ? forumRole(g) : roleNamed(g, name));
  return role ? { text: `<@&${role.id}> `, allowedMentions: { parse: [], roles: [role.id] } } : { text: "", allowedMentions: { parse: [] } };
}

export const WANTS = [P.ViewChannel, P.SendMessages, P.SendMessagesInThreads, P.EmbedLinks, P.ReadMessageHistory, P.AddReactions, P.PinMessages, P.ManageThreads, P.ManageRoles, P.ManageChannels, P.MentionEveryone, P.CreateEvents];

export const inviteUrl = () => (client?.application ? `https://discord.com/oauth2/authorize?client_id=${client.application.id}&scope=bot+applications.commands&permissions=${new PermissionsBitField(WANTS).bitfield}` : null);

/** Whether Discord tells Skeets who joins. Set as he signs in. */
export const sight = { arrivals: false };

export async function report(): Promise<Report> {
  const online = Boolean(client?.isReady());
  const g = guild();
  if (!g) return { online, fault: null, server: null, invite: inviteUrl(), arrivals: false, checks: [] };
  const checks: Check[] = (Object.keys(USES) as Use[]).flatMap((use) => {
    const { found, problem } = channelFor(use);
    if ("optional" in USES[use] && !found) return [];
    return { ok: !problem, label: `${USES[use].label}${found ? `, in ${found}` : ""}`, ...(problem && { fix: problem }) };
  });
  const top = g.members.me!.roles.highest.position;
  const canGive = g.members.me!.permissions.has(P.ManageRoles);
  const wrongWith = (role: Role) =>
    !harmless(role) ? "has staff permissions, so Skeets will not hand it out. Turn those off." : role.position >= top ? "is above Skeets. In Server Settings, Roles, drag Skeets above it." : !canGive ? "cannot be handed out yet. Give the Skeets role the Manage Roles permission." : null;
  // Skeets makes this one himself for the first person who links, if the server has none.
  const forum = forumRole(g);
  if (forum || !canGive) {
    const wrong = forum ? wrongWith(forum) : null;
    const fix = forum ? wrong && `This role ${wrong}` : `Make a role called ${FORUM_ROLES[0]}, and Skeets will hand it out.`;
    checks.push({ ok: !fix, label: `The ${forum?.name ?? FORUM_ROLES[0]} role`, ...(fix && { fix }) });
  }
  // The menu leaves out a role it cannot hand out, so say why it is missing.
  const badPings = canGive ? [...Object.values(PINGS).map((name) => roleNamed(g, name)), gamingRole(g), partnerRole(g)].flatMap((role) => (role && wrongWith(role) ? [`${role.name} ${wrongWith(role)}`] : [])) : [];
  if (badPings.length > 0) checks.push({ ok: false, label: "Ping roles", fix: badPings.join("\n") });
  const teams = await teamsHere(g);
  const badTeams = teams.flatMap((t) => (t.role && wrongWith(t.role) ? [`${t.role.name} ${wrongWith(t.role)}`] : []));
  const noRole = teams.filter((t) => !t.role).map((t) => t.name);
  const teamFix = lacking(g).length
    ? `Give the Skeets role the ${lacking(g).join(" and ")} permission${lacking(g).length > 1 ? "s" : ""}. He makes whatever is missing within a minute.`
    : badTeams.length
      ? badTeams.slice(0, 5).join("\n")
      : noRole.length
        ? `${noRole.join(", ")} ${noRole.length > 1 ? "have" : "has"} no role yet. Use \`/faction setup\` to make ${noRole.length > 1 ? "them" : "it"}.`
        : undefined;
  if (teams.length > 0) checks.push({ ok: !teamFix, label: "Team roles and channels", ...(teamFix && { fix: teamFix }) });
  checks.push(boostCheck(g));
  checks.push({ ok: sight.arrivals, label: "Seeing who joins and who boosts", ...(!sight.arrivals && { fix: "On the bot’s page at discord.com/developers, open Bot, turn on Server Members Intent and save. Then restart the website." }) });
  if (!g.members.me!.permissions.has(P.ManageRoles)) checks.push({ ok: false, label: "Making and handing out roles", fix: "Give the Skeets role the Manage Roles permission." });
  // Discord greets people as well unless it is told not to, and always in the same channel.
  const { channel: hello } = channelFor("welcome");
  if (sight.arrivals && hello && g.systemChannelId === hello.id && !g.systemChannelFlags.has("SuppressJoinNotifications"))
    checks.push({ ok: false, label: "One greeting for each new member", fix: "Discord posts its own as well. In Server Settings, Engagement, turn off the random welcome message." });
  if (!roleNamed(g, "moderator")) checks.push({ ok: false, label: "The Moderator role", fix: "Skeets pings it when something has waited two days." });
  return { online, fault: null, server: g.name, invite: null, arrivals: sight.arrivals, checks };
}
