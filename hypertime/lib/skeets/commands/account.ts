import { SlashCommandBuilder, StringSelectMenuBuilder, type GuildMember, type Role, type StringSelectMenuInteraction } from "discord.js";
import { db } from "../../db";
import { CODE_MINUTES, disconnect, makeCode, setAlerts, viewerFrom, type Alerts } from "../../discord-link";
import { act, type Module } from "../ask";
import { button, COLOR, embed, link, row } from "../cards";
import { getClient, guild, harmless, memberOf, PINGS, roleNamed } from "../home";
import { health } from "../relay";
import { count, plain } from "../text";
import { voice } from "../voice";

const ALERT_TEXT: Record<Alerts, string> = {
  MAIN: "I will message you about reviews, fights and your own threads.",
  ALL: "I will message you about everything, replies and coins included.",
  OFF: "I will not message you at all. Silence noted.",
};

/** Roles anyone may give themselves: the pings, and the teams on the forum. Never one with any power. */
async function choosable(): Promise<Role[]> {
  const g = guild()!;
  const factions = await db.faction.findMany({ orderBy: { name: "asc" }, select: { name: true } });
  return [...factions.map((f) => f.name), ...Object.values(PINGS)].flatMap((name) => roleNamed(g, name) ?? []).filter((r) => harmless(r) && r.editable).slice(0, 25);
}

async function roleMenu(member: GuildMember) {
  const roles = await choosable();
  if (roles.length === 0) return "There are no roles I can hand out yet. An admin can run `/setup` to see why.";
  const menu = new StringSelectMenuBuilder()
    .setCustomId("roles:set")
    .setPlaceholder("Choose your teams and pings")
    .setMinValues(0)
    .setMaxValues(roles.length)
    .addOptions(roles.map((r) => ({ label: r.name.slice(0, 100), value: r.id, default: member.roles.cache.has(r.id) })));
  return { embeds: [embed("Your roles").setDescription("Pick every team you are on and every ping you want. A team role opens that team’s channel. Leave out what you do not want.")], components: [row(menu)] };
}

const COMMANDS: [string, string][] = [
  ["Your account", "`/link` connects the forum, `/unlink` undoes it\n`/alerts` picks what I message you about\n`/roles` picks teams and pings\n`/coins`, `/inventory`, `/shop`, `/equip`"],
  ["Characters", "`/sheet` shows a character\n`/characters` lists a player’s\n`/claims` says who is taken\n`/free` says who opened up\n`/ranking` is the leaderboard"],
  ["Writing", "`/forum post`, `/forum reply`, `/forum search`\nHold or right-click your own message, then Apps, to send it to the forum\n`/bump` revives a quiet thread"],
  ["Fights and dice", "`/combat show` plays your turn\n`/combat start` challenges someone\n`/combat log` replays a fight\n`/roll 2d6+3`, `/roll strength`"],
  ["Lore", "`/codex search`, `/codex random`\n`/ask` answers questions\n`/wiki` links saved pages"],
  ["Staff", "Approve and deny from the review queue\n`/event` schedules an event\n`/wiki save`, `/setup`, `/status`"],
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
        .setDescription("Choose your teams and what you get pinged for")
        .addBooleanOption((o) => o.setName("post").setDescription("Moderators: leave a button in this channel for everyone")),
      actions: {
        "": act({
          who: "anyone",
          run: async (i) => {
            if (!i.options.getBoolean("post")) return roleMenu(await memberOf(i.user.id));
            const viewer = await viewerFrom(i.user.id);
            if (typeof viewer !== "object" || viewer.role === "USER") return voice.notMod;
            if (!i.channel?.isSendable()) return "I cannot post in this channel.";
            await i.channel.send({ embeds: [embed("Choose your roles").setDescription("Pick your team and what you want to be pinged for. You can change it whenever you like.")], components: [row(button("roles:open", "Choose my roles"))] });
            return "Posted.";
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
    "roles:open": { who: "anyone", tell: async (i) => roleMenu(await memberOf(i.user.id)) },
    "roles:set": {
      who: "anyone",
      run: async (i) => {
        const chosen = new Set((i as StringSelectMenuInteraction).values);
        const member = await memberOf(i.user.id);
        const roles = await choosable();
        const add = roles.filter((r) => chosen.has(r.id) && !member.roles.cache.has(r.id));
        const remove = roles.filter((r) => !chosen.has(r.id) && member.roles.cache.has(r.id));
        if (add.length) await member.roles.add(add, "Chosen with /roles");
        if (remove.length) await member.roles.remove(remove, "Chosen with /roles");
        const kept = roles.filter((r) => chosen.has(r.id)).map((r) => plain(r.name));
        return { content: kept.length ? `Done. You have: ${kept.join(", ")}.` : "Done. You have none of these roles now.", embeds: [], components: [] };
      },
    },
  },
};
