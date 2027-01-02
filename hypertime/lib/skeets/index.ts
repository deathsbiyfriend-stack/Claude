import {
  ActivityType, ChannelType, Client, DiscordAPIError, Events, GatewayDispatchEvents, GatewayIntentBits, MessageFlags, MessageFlagsBitField, Options, RESTJSONErrorCodes as Code, Team,
  type AnyThreadChannel, type AutocompleteInteraction, type Guild, type GuildMember, type Interaction, type InteractionEditReplyOptions, type RepliableInteraction,
} from "discord.js";
import { z } from "zod";
import { ApiError } from "../api";
import { IllegalMove } from "../combat-engine";
import { viewerFrom } from "../discord-link";
import { takeToken } from "../rate-limit";
import { isMod, type Viewer } from "../roles";
import type { Access, Action, Answer, Command, Filled, Module, Pages, Press } from "./ask";
import { account } from "./commands/account";
import { atlas } from "./commands/atlas";
import { boosterCommands } from "./commands/boosters";
import { characterPages, characters } from "./commands/characters";
import { combat, combatPages } from "./commands/combat";
import { comicPages, comics } from "./commands/comics";
import { economy, economyPages } from "./commands/economy";
import { faction } from "./commands/faction";
import { guide } from "./commands/guide";
import { invite } from "./commands/invite";
import { lore } from "./commands/lore";
import { pulse } from "./commands/pulse";
import { setup } from "./commands/setup";
import { staff } from "./commands/staff";
import { immunity, immunityPages } from "./commands/immunity";
import { wanted, wantedPages } from "./commands/wanted";
import { nemesis } from "./commands/nemesis";
import { timeline } from "./commands/timeline";
import { welcome } from "./commands/welcome";
import { writingCommands } from "./commands/writing";
import { isNews, lookSoon } from "./boosters";
import { askToSeeArrivals, greet } from "./greet";
import { setSkeets } from "./handle";
import { cameIn, linkMade, wentAway } from "./invites";
import { getSettings, guild, openHome, report, sight } from "./home";
import { plainName } from "./names";
import { logFault, rest, settleIn, wake } from "./relay";
import { foldRole, letMake, putRole, roleDesk } from "./role-desk";
import { voice } from "./voice";

/**
 * Skeets, the forum's Discord bot. He runs inside the website's own process and calls the same
 * functions its pages do, so a rule can never differ between the two. This file signs him in, checks
 * who is asking, and hands each request to lib/skeets/commands.
 */

const MODULES: Module[] = [account, characters, economy, combat, nemesis, lore, timeline, atlas, comics, pulse, writingCommands, wanted, immunity, faction, boosterCommands, invite, guide, setup, staff, welcome];
const commands = new Map<string, Command>(MODULES.flatMap((m) => m.commands.map((c) => [c.data.name, c] as const)));
const presses: Record<string, Press> = Object.assign({}, ...MODULES.map((m) => m.presses));
const forms: Record<string, Filled> = Object.assign({}, ...MODULES.map((m) => m.forms));
const pages: Pages = { ...characterPages, ...economyPages, ...combatPages, ...wantedPages, ...immunityPages, ...comicPages };

// ---- Who is asking

/** The forum account behind this person, if the action needs one. Decided by the forum, never by a Discord role. */
async function admit(who: Access, discordId: string): Promise<Viewer | null> {
  const viewer = await viewerFrom(discordId);
  if (typeof viewer === "string") {
    if (who === "anyone") return null;
    throw new ApiError(401, voice[viewer]);
  }
  if (who === "mod" && !isMod(viewer)) throw new ApiError(403, voice.notMod);
  if (who === "member" && viewer.needsConfirm) throw new ApiError(403, "Confirm your email on the forum first. The link is in your inbox.");
  return viewer;
}

const wordsFor = (error: unknown): string | null => {
  if (error instanceof ApiError || error instanceof IllegalMove) return error.message;
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? null;
  return null;
};

/** Another copy of Skeets answered first, or Discord gave up waiting. Either way there is nobody to talk to. */
const tooLate = (error: unknown) => error instanceof DiscordAPIError && (error.code === Code.InteractionHasAlreadyBeenAcknowledged || error.code === Code.UnknownInteraction);

const shape = (answer: Answer): InteractionEditReplyOptions => ({ allowedMentions: { parse: [] }, ...(typeof answer === "string" ? { content: answer, embeds: [], components: [] } : answer) });

/** Says what went wrong, always in private. */
async function complain(i: RepliableInteraction, error: unknown, isPublic = false) {
  if (tooLate(error)) return;
  const words = wordsFor(error);
  if (!words) await logFault(i.isCommand() ? `/${i.commandName}` : i.isMessageComponent() || i.isModalSubmit() ? i.customId.split(":").slice(0, 2).join(":") : "a request", error);
  const content = words ?? voice.flux();
  try {
    if (!i.deferred && !i.replied) await i.reply({ content, flags: MessageFlags.Ephemeral });
    else if (i.isMessageComponent() && !i.ephemeral) await i.followUp({ content, flags: MessageFlags.Ephemeral });
    else if (isPublic) {
      await i.deleteReply();
      await i.followUp({ content, flags: MessageFlags.Ephemeral });
    } else await i.editReply({ content, embeds: [], components: [] });
  } catch (late) {
    if (!tooLate(late)) console.error("Skeets could not explain himself:", late);
  }
}

// ---- Requests

const busy = new Set<string>(); // messages whose one-time button has been pressed

async function perform(i: Interaction) {
  if (i.guildId !== getSettings().guildId) return void (i.isRepliable() && (await i.reply({ content: voice.elsewhere, flags: MessageFlags.Ephemeral })));
  if (i.isAutocomplete()) return suggest(i);
  if (!i.isRepliable()) return;
  if (!takeToken(`skeets:${i.user.id}`, 15, 20_000)) throw new ApiError(429, voice.slow);

  if (i.isChatInputCommand() || i.isMessageContextMenuCommand()) {
    const command = commands.get(i.commandName);
    const action = command?.actions[(i.isChatInputCommand() && i.options.getSubcommand(false)) || ""] as Action<typeof i> | undefined;
    if (!action) throw new ApiError(404, "That command has been retired. Close and reopen Discord to see the current list.");
    if ("form" in action) return void (await i.showModal(await action.form(i, (await admit(action.who, i.user.id))!)));
    const shared = Boolean(action.open || (i.isChatInputCommand() && i.options.getBoolean("share")));
    // Discord accepts one first answer to each request. Taking it before doing any work means that if two
    // copies of Skeets are awake, only one of them ever gets as far as spending coins.
    await i.deferReply(shared ? {} : { flags: MessageFlags.Ephemeral });
    try {
      await i.editReply(shape(await action.run(i, (await admit(action.who, i.user.id))!)));
    } catch (error) {
      await complain(i, error, shared);
    }
    return;
  }

  if (i.isModalSubmit()) {
    const [a, b, ...args] = i.customId.split(":");
    const filled = forms[`${a}:${b}`];
    if (!filled) return;
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    return void (await i.editReply(shape(await filled.run(i, args, (await admit(filled.who, i.user.id))!))));
  }

  if (!i.isButton() && !i.isStringSelectMenu()) return;
  const [a, b, ...args] = i.customId.split(":");
  // In a channel Skeets cannot see, Discord hands over the message as plain data, where the flags are a number.
  const isPrivate = new MessageFlagsBitField(i.message.flags).has(MessageFlags.Ephemeral);
  if (a === "page") {
    await i.deferUpdate();
    // A list everyone can see shows only what everyone may see, whoever turns the page.
    const viewer = isPrivate ? await admit("anyone", i.user.id) : null;
    return void (await i.editReply(shape(await pages[b](args.slice(1), Number(args[0]) || 1, viewer))));
  }
  const press = presses[`${a}:${b}`];
  if (!press) return;
  if ("form" in press) return void (await i.showModal(await press.form(i, args, (await admit(press.who, i.user.id))!)));
  if ("tell" in press) {
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      await i.editReply(shape(await press.tell(i, args, (await admit(press.who, i.user.id))!)));
    } catch (error) {
      if (tooLate(error)) return;
      if (!wordsFor(error)) await logFault(`${a}:${b}`, error);
      await i.editReply({ content: wordsFor(error) ?? voice.flux() });
    }
    return;
  }
  await i.deferUpdate();
  if (press.once && busy.has(i.message.id)) throw new ApiError(409, voice.used);
  if (press.once) busy.add(i.message.id);
  try {
    await i.editReply(shape(await press.run(i, args, (await admit(press.who, i.user.id))!)));
  } catch (error) {
    if (press.once) busy.delete(i.message.id);
    throw error;
  }
  if (busy.size > 500) busy.clear();
}

async function suggest(i: AutocompleteInteraction) {
  const complete = commands.get(i.commandName)?.complete;
  const viewer = complete && takeToken(`suggest:${i.user.id}`, 60, 20_000) ? await viewerFrom(i.user.id) : null;
  await i.respond(complete && viewer ? (await complete(i, typeof viewer === "string" ? null : viewer)).slice(0, 25) : []);
}

// ---- The server

/** Skeets settles in the first server that belongs to whoever made him. Being added to a stranger's does nothing. */
async function moveIn(client: Client<true>, g: Guild) {
  const wanted = process.env.DISCORD_SERVER_ID;
  if (guild() && !(wanted && wanted !== getSettings().guildId)) return;
  if (wanted ? g.id !== wanted : !(await isOurs(client, g))) return;
  if (getSettings().guildId !== g.id) await settleIn(g.id);
  await register(g);
  wake();
}

async function isOurs(client: Client<true>, g: Guild) {
  const { owner } = await client.application.fetch();
  const owners = owner instanceof Team ? [...owner.members.keys()] : owner ? [owner.id] : [];
  return owners.includes(g.ownerId) || (await Promise.all(owners.map((id) => g.members.fetch(id).then((m) => m.permissions.has("ManageGuild"), () => false)))).some(Boolean);
}

const register = (g: Guild) => g.commands.set([...commands.values()].map((c) => c.data.toJSON()));

/** New posts in the plotting forum get their first message pinned, and a hand for people to raise. */
async function newPlot(thread: AnyThreadChannel) {
  if (thread.guildId !== getSettings().guildId || thread.parent?.type !== ChannelType.GuildForum || plainName(thread.parent.name) !== "plotting") return;
  // Discord announces the post a moment before its first message exists.
  await new Promise((done) => setTimeout(done, 1500));
  const first = await thread.fetchStarterMessage();
  await first?.react("🙋");
  await first?.pin();
}

// ---- Starting and stopping

const quietly = (where: string, work: Promise<unknown>) => void work.catch((error) => (error instanceof DiscordAPIError ? console.error(`Skeets, ${where}: ${error.message}`) : console.error(`Skeets, ${where}:`, error)));

export function startSkeets(token: string) {
  let client: Client | undefined;
  let fault: string | null = null;
  let stopped = false;
  const timers: NodeJS.Timeout[] = [];

  const build = (arrivals: boolean) => {
    const client = new Client({
      // Seeing who joins needs Discord's permission. He never asks to read messages.
      intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildScheduledEvents, ...(arrivals ? [GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildInvites] : [])],
      allowedMentions: { parse: [] },
      // He works from the forum's database, so there is no reason to keep Discord in memory as well.
      makeCache: Options.cacheWithLimits({ ...Options.DefaultMakeCacheSettings, MessageManager: 0, ReactionManager: 0, PresenceManager: 0, GuildMemberManager: { maxSize: 50, keepOverLimit: (m) => m.id === m.client.user.id }, UserManager: { maxSize: 100, keepOverLimit: (u) => u.id === u.client.user.id } }),
      ...(process.env.DISCORD_API_URL && { rest: { api: process.env.DISCORD_API_URL } }),
    });

    // An "error" event with nobody listening would take the whole website down with it.
    client.on(Events.Error, (error) => console.error("Skeets lost his connection for a moment:", error.message));
    client.on(Events.Invalidated, () => {
      fault = "Discord ended the connection, usually because the key was changed. Save the new one as DISCORD_BOT_TOKEN.";
      console.error(`Skeets: ${fault}`);
    });
    client.on(Events.InteractionCreate, (i) => void perform(i).catch((error) => (i.isRepliable() ? complain(i, error) : tooLate(error) || console.error("Skeets could not make suggestions:", error))));
    client.on(Events.GuildCreate, (g) => quietly("joining a server", moveIn(client as Client<true>, g)));
    client.on(Events.GuildMemberAdd, (member) => quietly("greeting somebody", greet(member)));
    client.on(Events.GuildMemberAdd, (member) => quietly("finding out who invited somebody", cameIn(member)));
    // Straight from Discord, because the library only passes on the few members it keeps in mind.
    client.ws.on(GatewayDispatchEvents.GuildMemberRemove, (gone) => quietly("noting that somebody left", wentAway(gone.guild_id, gone.user)));
    client.on(Events.InviteCreate, (made) => void (made.guild?.id === getSettings().guildId && quietly("noting a new invite link", linkMade(made.channelId, made.maxUses))));
    const boosted = (g: Guild) => {
      if (g.id !== getSettings().guildId) return;
      lookSoon();
      setTimeout(() => wake(0), 9_000).unref();
    };
    const changed = (m: Pick<GuildMember, "id" | "guild">, since: number | null) => void (isNews(m.id, since) && boosted(m.guild));
    client.on(Events.GuildMemberUpdate, (_, member) => changed(member, member.premiumSinceTimestamp));
    // For the many he does not keep in mind, Discord's update arrives as this instead.
    client.on(Events.GuildMemberAvailable, (member) => changed(member, member.premiumSinceTimestamp ?? null));
    client.on(Events.GuildMemberRemove, (member) => changed(member, null));
    client.on(Events.GuildUpdate, (before, now) => void (before.premiumSubscriptionCount !== now.premiumSubscriptionCount && boosted(now)));
    client.on(Events.ThreadCreate, (thread, isNew) => void (isNew && quietly("a new plot", newPlot(thread))));
    client.on(Events.ThreadUpdate, (_, thread) => {
      if (thread.archived && !thread.locked && thread.parentId && getSettings().keepOpen.includes(thread.parentId)) quietly("keeping a thread open", thread.setArchived(false));
    });

    client.once(Events.ClientReady, async (ready) => {
      try {
        console.log(`Skeets is awake as ${ready.user.tag}.`);
        await openHome(ready);
        const home = guild();
        if (home) await register(home).catch((error) => console.error("Skeets could not list his commands:", error));
        for (const g of ready.guilds.cache.values()) await moveIn(ready, g);
        if (!guild()) console.log("Skeets is not in your server yet. Open Admin, then Discord, on the website to add him.");
        const think = () => void ready.user.setPresence({ activities: [{ type: ActivityType.Custom, name: "status", state: voice.statuses[Math.floor(Math.random() * voice.statuses.length)] }] });
        think();
        timers.push(setInterval(think, 5 * 60_000), setInterval(() => (guild() ? wake(0) : ready.guilds.cache.forEach((g) => quietly("joining a server", moveIn(ready, g)))), 60_000));
        wake();
      } catch (error) {
        console.error("Skeets could not settle in:", error);
      }
    });

    return client;
  };

  // A client keeps the permissions it was made with, so each try gets a new one.
  const signIn = async (attempt = 1, mayAsk = true): Promise<void> => {
    if (stopped) return;
    try {
      sight.arrivals = mayAsk && (await askToSeeArrivals(token));
      client = build(sight.arrivals);
      await client.login(token);
      fault = null;
    } catch (error) {
      const { code, message } = error as { code?: string; message: string };
      // The key never appears in the message, but nothing about it belongs in a log either.
      if (code === "TokenInvalid" || /token/i.test(message)) {
        fault = "Discord did not accept the key. Copy a new one from the Bot page and save it as DISCORD_BOT_TOKEN again.";
        return console.error(`Skeets: ${fault}`);
      }
      const refused = mayAsk && /intents/i.test(message);
      fault = "Discord cannot be reached right now. Skeets keeps trying.";
      console.error(`Skeets could not sign in: ${message}`);
      setTimeout(() => void signIn(attempt + 1, mayAsk && !refused), refused ? 1000 : Math.min(attempt * 15_000, 5 * 60_000)).unref();
    }
  };
  void signIn();

  const skeets = { wake: () => wake(), report: async () => ({ ...(await report()), fault }), roleDesk, putRole, foldRole, letMake };
  setSkeets(skeets);
  return {
    async stop() {
      stopped = true;
      timers.forEach(clearInterval);
      setSkeets(undefined);
      await rest();
      await client?.destroy();
    },
  };
}
