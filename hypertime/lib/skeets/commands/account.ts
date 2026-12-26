import { SlashCommandBuilder, type GuildTextBasedChannel, type StringSelectMenuInteraction } from "discord.js";
import { db } from "../../db";
import { CODE_MINUTES, disconnect, makeCode, setAlerts, viewerFrom, type Alerts } from "../../discord-link";
import { act, mayPost, postable, type Module } from "../ask";
import { COLOR, embed, link, row } from "../cards";
import { getClient, getSettings, guild, memberOf, saveSettings } from "../home";
import { chooseRoles, isMenu, roleMenu, rolePanels, rolesHub } from "../menus";
import { health } from "../relay";
import { count, plain } from "../text";
import { voice } from "../voice";

const ALERT_TEXT: Record<Alerts, string> = {
  MAIN: "I will message you about reviews, fights and your own threads.",
  ALL: "I will message you about everything, replies and coins included.",
  OFF: "I will not message you at all. Silence noted.",
};

/** Leaves the pictures and buttons for choosing roles in a channel, and takes away the last set. */
async function postPanels(channel: GuildTextBasedChannel) {
  const old = getSettings().panels;
  const messageIds: string[] = [];
  for (const { card } of rolePanels()) messageIds.push((await channel.send(card)).id);
  await saveSettings({ panels: { channelId: channel.id, messageIds } });
  const was = old && guild()!.channels.cache.get(old.channelId);
  if (was?.isTextBased()) for (const id of old!.messageIds) await was.messages.delete(id).catch(() => null);
}

const COMMANDS: [string, string][] = [
  ["Your account", "`/link` connects the forum, `/unlink` undoes it\n`/alerts` picks what I message you about\n`/roles` picks your team, name color, pings, time zone and more\n`/coins`, `/inventory`, `/shop`, `/equip`"],
  ["Characters", "`/sheet` shows a character\n`/characters` lists a player’s\n`/claims` says who is taken\n`/free` says who opened up\n`/ranking` is the leaderboard"],
  ["Writing", "`/forum post`, `/forum reply`, `/forum search`\nHold or right-click your own message, then Apps, to send it to the forum\n`/bump` revives a quiet thread"],
  ["Fights and dice", "`/combat show` plays your turn\n`/combat start` challenges someone\n`/combat log` replays a fight\n`/roll 2d6+3`, `/roll strength`"],
  ["Lore", "`/codex search`, `/codex random`\n`/ask` answers questions\n`/wiki` links saved pages"],
  ["Staff", "Approve and deny from the review queue\n`/event` schedules an event\n`/welcome` rewords the greeting for new members\n`/roles post` leaves the role menus in a channel\n`/wiki save`, `/setup`, `/status`"],
];

export const account: Module = {
  commands: [
    {
      data: new SlashCommandBuilder().setName("link").setDescription("Connect your Discord to your account on the forum"),
      actions: {
        "": act({
          who: "anyone",
          run: async (i) => {
            const now = await viewerFrom(i.user.id);
            if (typeof now === "object") return `You are already connected as **${plain(now.username)}**. To change that, run \`/unlink\` first.`;
            if (now === "banned") return voice.banned;
            const code = await makeCode(i.user.id, i.user.username);
            return {
              embeds: [embed(code, COLOR.blue).setDescription(`This is your code. Press the button, check that it says **${plain(i.user.username)}**, and press Connect. You need to be signed in to the forum.\n\nIt works once, for ${CODE_MINUTES} minutes. Never give it to anyone.`)],
              components: [row(link(`/settings?code=${code}#discord`, "Connect my account"))],
            };
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("unlink").setDescription("Disconnect your Discord from the forum"),
      actions: {
        "": act({
          who: "anyone",
          run: async (i) => {
            const row = await db.discordLink.findUnique({ where: { discordId: i.user.id }, select: { userId: true } });
            return row && (await disconnect(row.userId)) ? "Disconnected. I will take back any roles I gave you. It has been a privilege." : "You are not connected to the forum, so there is nothing to undo.";
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName("alerts")
        .setDescription("Choose what Skeets sends you a direct message about")
        .addStringOption((o) => o.setName("about").setDescription("How much you want to hear").setRequired(true).addChoices({ name: "Reviews, fights and my threads", value: "MAIN" }, { name: "Everything", value: "ALL" }, { name: "Nothing", value: "OFF" })),
      actions: {
        "": act({
          who: "linked",
          run: async (i, viewer) => {
            const about = i.options.getString("about", true) as Alerts;
            await setAlerts(viewer.id, about);
            return ALERT_TEXT[about];
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName("roles")
        .setDescription("Choose your team, name color, pings, time zone, pronouns and more")
        .addBooleanOption((o) => o.setName("post").setDescription("Moderators: leave the menus in this channel for everyone")),
      actions: {
        "": act({
          who: "anyone",
          run: async (i) => {
            if (!i.options.getBoolean("post")) return rolesHub(await memberOf(i.user.id));
            if (!(await mayPost(i))) return voice.notMod;
            const channel = postable(i);
            if (typeof channel === "string") return channel;
            await postPanels(channel);
            return "Posted. Delete any you do not want. To put them somewhere else, use this again there and I will clear these away.";
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("help").setDescription("Everything Skeets can do"),
      actions: { "": act({ who: "anyone", run: async () => ({ embeds: [embed("At your service").setDescription("My databanks are the forum’s databanks. Answers are private unless you choose to share them.").addFields(COMMANDS.map(([name, value]) => ({ name, value })))] }) }) },
    },
    {
      data: new SlashCommandBuilder().setName("status").setDescription("Check that Skeets, the forum and the database are all awake"),
      actions: {
        "": act({
          who: "anyone",
          run: async () => {
            const client = getClient();
            const start = performance.now();
            await db.$queryRaw`SELECT 1`;
            const database = Math.round(performance.now() - start);
            const site = await fetch(`http://localhost:${process.env.PORT || 3000}/rules`, { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
            const ago = Math.round((Date.now() - health.lastSweep) / 1000);
            const good = site && ago < 180;
            return {
              embeds: [
                embed(good ? "All systems operational" : "Temporal interference detected", good ? COLOR.green : COLOR.red).addFields(
                  { name: "Discord", value: client.ws.ping >= 0 ? `${client.ws.ping} ms` : "Connected", inline: true },
                  { name: "Forum", value: site ? "Online" : "Not answering", inline: true },
                  { name: "Database", value: `${database} ms`, inline: true },
                  { name: "Last check of the forum", value: health.lastSweep ? `${count(ago, "second")} ago` : "Not yet", inline: true },
                  { name: "Awake for", value: process.uptime() < 3600 ? count(Math.floor(process.uptime() / 60), "minute") : count(Math.floor(process.uptime() / 3600), "hour"), inline: true },
                ),
              ],
            };
          },
        }),
      },
    },
  ],
  presses: {
    "roles:open": { who: "anyone", tell: async (i, [key]) => (isMenu(key) ? roleMenu(await memberOf(i.user.id), key) : rolesHub(await memberOf(i.user.id))) },
    "roles:hub": { who: "anyone", run: async (i) => rolesHub(await memberOf(i.user.id)) },
    "roles:menu": { who: "anyone", run: async (i, [key]) => (isMenu(key) ? roleMenu(await memberOf(i.user.id), key) : rolesHub(await memberOf(i.user.id))) },
    "roles:set": {
      who: "anyone",
      run: async (i, [key]) => {
        if (!isMenu(key)) return rolesHub(await memberOf(i.user.id));
        const said = await chooseRoles(await memberOf(i.user.id), key, new Set((i as StringSelectMenuInteraction).values));
        return roleMenu(await memberOf(i.user.id), key, said);
      },
    },
  },
};
