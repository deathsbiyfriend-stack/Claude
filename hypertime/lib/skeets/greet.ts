import { DiscordAPIError, REST, Routes, type GuildMember } from "discord.js";
import { db } from "../db";
import { takeToken } from "../rate-limit";
import { button, embed, link, row, type Card } from "./cards";
import { channelFor, getSettings, guild, saveSettings } from "./home";
import { artFor } from "./menus";
import { wake } from "./relay";
import { clip, plain } from "./text";
import { voice } from "./voice";

/** What new members see: a greeting when they arrive, and a message that stays in the welcome channel. Staff can reword both with /welcome edit. */

export const GREETING = `Right on time, exactly as history recorded it.

The story is written on our website. Press **Join the forum** to make your account, then **Choose my roles** so people know who you are.

When you are ready, come and say hi.`;

export const WELCOME = `**Every story happened. Write yours.**

This is where we hang out. The roleplay itself is on our website.

1. Press **Join the forum** and make your account.
2. Press **Choose my roles** for your team, your name color, your pings and more.
3. Read the rules, then come and say hi.
4. Want to play? Make a character on the website, and a moderator reads it.
5. Type \`/link\` here. Skeets connects your account and tells you when your character is approved.`;

const buttons = () => row(link("/register", "Join the forum"), button("roles:open", "Choose my roles"), link("/boards", "Look around first"));

export function greetingCard(discordId: string): Card | null {
  const words = getSettings().greeting ?? GREETING;
  if (!words.trim()) return null;
  return { content: voice.arrived(`<@${discordId}>`), embeds: [embed(`Welcome to ${plain(guild()!.name)}`).setDescription(clip(words.replaceAll("{name}", `<@${discordId}>`), 4000)).setImage(artFor("welcome"))], components: [buttons()] };
}

export const welcomeCard = (): Card => ({ embeds: [embed(`Welcome to ${plain(guild()!.name)}`).setDescription(clip(getSettings().welcome || WELCOME, 4000)).setImage(artFor("welcome"))], components: [buttons()] });

/** Rewords the message in the welcome channel, if there is one. */
export async function refreshWelcome() {
  const at = getSettings().welcomeAt;
  if (!at) return;
  const channel = guild()?.channels.cache.get(at.channelId);
  if (!channel?.isTextBased()) return;
  await channel.messages.edit(at.messageId, welcomeCard()).catch(() => saveSettings({ welcomeAt: null }));
}

export async function greet(member: GuildMember) {
  if (member.guild.id !== getSettings().guildId || member.user.bot) return;
  // Discord took their roles away when they left. Whoever was connected gets them back.
  const { count: known } = await db.discordLink.updateMany({ where: { discordId: member.id }, data: { given: [] } });
  if (known > 0) wake();
  const card = greetingCard(member.id);
  const { channel } = channelFor("welcome");
  // A raid of new accounts is not worth hundreds of greetings.
  if (!card || !channel || !takeToken("skeets:greet", 10, 60_000)) return;
  // While a new version of the site starts, two copies see everybody arrive.
  const { count: first } = await db.discordPost.createMany({ data: [{ key: `greet:${member.id}:${member.joinedTimestamp ?? 0}`, open: false }], skipDuplicates: true });
  if (first === 0) return;
  await channel.send({ ...card, allowedMentions: { parse: [], users: [member.id] } });
}

// ---- Being told who arrives

/** Discord only says who joined to bots that have asked. The switch is on the bot's own page, and a bot may turn it on for itself. */
const SEES = (1 << 14) | (1 << 15);
const ASK = 1 << 15;

export async function askToSeeArrivals(token: string): Promise<boolean> {
  const rest = new REST({ version: "10", ...(process.env.DISCORD_API_URL && { api: process.env.DISCORD_API_URL }) }).setToken(token);
  try {
    const { flags = 0 } = (await rest.get(Routes.currentApplication())) as { flags?: number };
    if (!(flags & SEES)) await rest.patch(Routes.currentApplication(), { body: { flags: flags | ASK } });
    return true;
  } catch (error) {
    // Discord said no. Anything else is the network, and signing in is about to find that out too.
    if (!(error instanceof DiscordAPIError)) throw error;
    console.error("Skeets cannot see who joins:", error.message);
    return false;
  }
}
