import { SlashCommandBuilder, type StringSelectMenuInteraction } from "discord.js";
import { db } from "../../db";
import { CODE_MINUTES, disconnect, makeCode, setAlerts, viewerFrom, type Alerts } from "../../discord-link";
import { act, mayPost, postable, type Module } from "../ask";
import { COLOR, embed, link, row } from "../cards";
import { getClient, memberOf } from "../home";
import { chooseRoles, isMenu, roleMenu, rolesHub } from "../menus";
import { leave } from "../posts";
import { health } from "../relay";
import { count, plain } from "../text";
import { voice } from "../voice";

const ALERT_TEXT: Record<Alerts, string> = {
  MAIN: "I will message you about reviews, fights, your own threads, new messages on your phone, your wanted list and your boost.",
  ALL: "I will message you about everything, replies and coins included.",
  OFF: "I will not message you at all. Silence noted.",
};

const COMMANDS: [string, string][] = [
  ["Start here", "`/guide` explains how everything works\n`/rules` shows the rules"],
  ["Your account", "`/link` connects the forum, `/unlink` undoes it\n`/invite link` is your own link to this server, and brings coins for everybody who uses it\n`/alerts` picks what I message you about\n`/roles` picks your teams, name color, pings, connections, RP requests and more\n`/faction` picks your teams, or matches them to your characters\n`/coins`, `/inventory`, `/shop`, `/equip`"],
  ["Characters", "`/sheet` shows a character\n`/characters` lists a player’s\n`/claims` says who is taken\n`/free` says who opened up\n`/wanted add` and `/wanted list` are for characters people hope to see\n`/ranking` is the leaderboard"],
  ["Writing", "`/forum turns` lists the threads that wait for you\n`/forum post`, `/forum reply`, `/forum search`\nHold or right-click your own message, then Apps, to send it to the forum\n`/bump` revives a quiet thread"],
  ["Fights and dice", "`/combat show` plays your turn\n`/combat start` challenges someone\n`/combat log` replays a fight\n`/combat skirmishes` shows team fights you can join\n`/immunity list` says who is immune to what\n`/roll 2d6+3`, `/roll strength`"],
  ["Boss fights", "`/nemesis fights` shows who needs heroes\n`/nemesis look` reads somebody’s threat file\n`/nemesis mine` is about your own"],
  ["Comics", "`/comics new` shows what just came in\n`/comics look` opens one\n`/comics mine` is your own Long Box"],
  ["The Time Stream", "`/timeline now`, `/timeline era`\n`/timeline add` writes into history"],
  ["The Atlas", "`/atlas where` finds somebody, `/atlas move` takes yours somewhere\n`/atlas place`, `/atlas now`"],
  ["Pulse", "`/pulse recent` shows what the characters are posting\n`/pulse profile` looks somebody up"],
  ["Lore", "`/codex search`, `/codex random`\n`/ask` answers questions\n`/wiki` links saved pages"],
  ["Boosting", "`/boosters me` shows your perks and your coins\n`/boosters list` shows everybody who boosts the server"],
  ["Staff", "Approve and deny from the review queue\n`/event` schedules an event\n`/setup everything` posts the welcome, the rules, the guide and the role menus\n`/setup rules` and `/welcome edit` change the words\n`/setup channels` says where I post\n`/boosters thanks` posts the monthly thank-you, and `/boosters setup` makes their roles and channel\n`/wiki save`, `/status`"],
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
        .setDescription("Choose your teams, name color, pings, time zone, pronouns and more")
        .addBooleanOption((o) => o.setName("post").setDescription("Moderators: leave the menus in this channel for everyone")),
      actions: {
        "": act({
          who: "anyone",
          run: async (i) => {
            if (!i.options.getBoolean("post")) return rolesHub(await memberOf(i.user.id));
            if (!(await mayPost(i))) return voice.notMod;
            const channel = postable(i);
            if (typeof channel === "string") return channel;
            await leave("roles", channel);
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
