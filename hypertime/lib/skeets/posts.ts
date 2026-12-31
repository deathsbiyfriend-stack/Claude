import { createHash } from "node:crypto";
import { DiscordAPIError, type GuildTextBasedChannel } from "discord.js";
import { db } from "../db";
import type { Card } from "./cards";
import { welcomeCard } from "./greet";
import { guideCard, rulesCard, rulesText } from "./guide";
import { edit, getSettings, guild, PLACES, roomNamed, savedIds, saveSettings, shutOut, type Place } from "./home";
import { rolePanels } from "./menus";
import { KEYS } from "./team-setup";

/** The messages staff ask Skeets to leave in a channel. There is one of each, and it can be reworded where it is. */

const KEPT: Record<Exclude<Place, "roles">, { at: "welcomeAt" | "rulesAt" | "guideAt"; card: () => Card }> = {
  welcome: { at: "welcomeAt", card: welcomeCard },
  rules: { at: "rulesAt", card: rulesCard },
  guide: { at: "guideAt", card: guideCard },
};

async function remove(channelId: string, messageIds: string[]) {
  const channel = guild()!.channels.cache.get(channelId);
  if (channel?.isTextBased()) for (const id of messageIds) await channel.messages.delete(id).catch(() => null);
}

/** Leaves a message in a channel and takes the last one away. With `keep`, one that is already there is reworded and stays where it is. */
export async function leave(place: Place, channel: GuildTextBasedChannel, keep = false): Promise<"posted" | "updated"> {
  if (place === "roles") return leavePanels(channel, keep);
  const { at, card } = KEPT[place];
  const old = getSettings()[at];
  if (keep && old?.channelId === channel.id && (await edit(old, card()))) return "updated";
  const { id } = await channel.send(card());
  await saveSettings({ [at]: { channelId: channel.id, messageId: id } });
  if (old) await remove(old.channelId, [old.messageId]);
  return "posted";
}

const markOf = (words: ReturnType<typeof rolePanels> | string) => createHash("sha256").update(JSON.stringify(words)).digest("hex").slice(0, 16);
let current: string | undefined;

/** An update can change what the role menus say. The ones in the server are then reworded where they are, once. */
export async function rewordMenus() {
  const { panels } = getSettings();
  if (!panels || panels.said === (current ??= markOf(rolePanels()))) return;
  const cards = rolePanels();
  try {
    if (panels.messageIds.length === cards.length) for (const [i, { card }] of cards.entries()) await edit({ channelId: panels.channelId, messageId: panels.messageIds[i] }, card);
  } catch (error) {
    // Staff may have shut Skeets out of that channel. The buttons work as before, so he does not keep trying.
    if (!(error instanceof DiscordAPIError)) throw error;
    console.error("Skeets could not reword the role menus:", error.message);
  }
  await saveSettings({ panels: { ...panels, said: current } });
}

async function leavePanels(channel: GuildTextBasedChannel, keep: boolean) {
  const old = getSettings().panels;
  const panels = rolePanels();
  if (keep && old?.channelId === channel.id && old.messageIds.length === panels.length) {
    let all = true;
    for (const [i, { card }] of panels.entries()) all &&= await edit({ channelId: channel.id, messageId: old.messageIds[i] }, card);
    if (all) return "updated";
  }
  const messageIds: string[] = [];
  for (const { card } of panels) messageIds.push((await channel.send(card)).id);
  await saveSettings({ panels: { channelId: channel.id, messageIds, said: markOf(panels) } });
  if (old) await remove(old.channelId, old.messageIds);
  // One of the nine is the team menu, so the one that stood alone can go.
  const saved = await savedIds(guild()!);
  if (saved.has(KEYS.message)) {
    await remove(saved.get(KEYS.picker) ?? "", [saved.get(KEYS.message)!]);
    await db.discordConfig.deleteMany({ where: { guildId: guild()!.id, key: KEYS.message } });
  }
  return "posted";
}

/** Rewords a message that was left earlier, if it is still there. */
export async function refresh(place: Exclude<Place, "roles">) {
  const { at, card } = KEPT[place];
  const old = getSettings()[at];
  if (old && !(await edit(old, card()))) await saveSettings({ [at]: null });
}

/** An update can change the rules too. The message in the server then changes with them, once, unless staff wrote their own. */
export async function rewordRules() {
  const { rules, rulesAt } = getSettings();
  const said = markOf(rulesText());
  if (rules || !rulesAt || rulesAt.said === said) return;
  try {
    await refresh("rules");
  } catch (error) {
    if (!(error instanceof DiscordAPIError)) throw error;
    console.error("Skeets could not reword the rules:", error.message);
  }
  const now = getSettings().rulesAt;
  if (now) await saveSettings({ rulesAt: { ...now, said } });
}

/** The channel a message belongs in: the one staff chose, else where it is now, else one with the right name. Or why not. */
export function placeFor(place: Place, chosen?: GuildTextBasedChannel | null): GuildTextBasedChannel | string {
  const settings = getSettings();
  const was = place === "roles" ? settings.panels : settings[KEPT[place].at];
  const now = was && guild()!.channels.cache.get(was.channelId);
  const channel = (chosen ?? now ?? roomNamed(PLACES[place].names)) as GuildTextBasedChannel | null;
  if (!channel) return `I found no channel called **${PLACES[place].names[0]}**. Make one, then ask me again.`;
  return shutOut(channel) ?? channel;
}
