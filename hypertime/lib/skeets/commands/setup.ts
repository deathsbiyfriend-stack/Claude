import { ChannelType, PermissionFlagsBits, SlashCommandBuilder, type GuildTextBasedChannel } from "discord.js";
import { ApiError } from "../../api";
import { act, form, mayPost, runsServer, writing, zoneChoices, type Module } from "../ask";
import { button, COLOR, embed, row, type Card } from "../cards";
import { rulesCard, rulesText } from "../guide";
import { getSettings, PLACES, report, saveSettings, USES, type Place, type Settings, type Use } from "../home";
import { leave, placeFor, refresh } from "../posts";
import { wake } from "../relay";
import { count, plain, stack } from "../text";
import { voice } from "../voice";
import { knownZone } from "../when";

const NOT_YOURS = "Only somebody who can manage this server may adjust my settings. Security protocol. I wrote it.";
const PINGED = { nobody: "Nobody is pinged for news.", here: "News pings everyone who is online.", events: "News pings the Event pings role.", players: "News pings everyone who has connected their forum account." };

async function channelsCard(): Promise<Card> {
  const { server, checks } = await report();
  const good = checks.filter((c) => c.ok);
  const bad = checks.filter((c) => !c.ok);
  const { newsPing, keepOpen, zone } = getSettings();
  const e = embed(bad.length ? "Almost there" : "All systems operational", bad.length ? COLOR.gold : COLOR.green).setDescription(
    stack([`Serving **${plain(server ?? "")}**.`, ...bad.map((c) => `\n⚠️ **${plain(c.label)}**\n${c.fix}`), good.length ? `\n${good.map((c) => `✅ ${plain(c.label)}`).join("\n")}` : ""]),
  );
  return { embeds: [e.addFields({ name: "Choices", value: `${PINGED[newsPing]}\nEvents use ${zone.replace(/_/g, " ")} time unless you say otherwise.${keepOpen.length ? `\nThreads stay open in ${keepOpen.map((id) => `<#${id}>`).join(", ")}.` : ""}` })] };
}

const REWORD = { rules: button("setup:words", "Change the rules").setEmoji("✏️"), welcome: button("welcome:words", "Change the welcome").setEmoji("✏️") };

/** Leaves one message where it belongs, or says why it could not. */
async function put(place: Place, chosen?: GuildTextBasedChannel | null) {
  const channel = placeFor(place, chosen);
  if (typeof channel === "string") return { ok: false, line: `⚠️ **${PLACES[place].label}**\n${channel}` };
  const did = await leave(place, channel, true);
  return { ok: true, line: `✅ **${PLACES[place].label}** ${did === "posted" ? "went up in" : "was already there, so I updated it in"} <#${channel.id}>` };
}

const rulesWords = async (i: Parameters<typeof mayPost>[0]) => {
  if (!(await mayPost(i))) throw new ApiError(403, voice.notMod);
  return form("setup:rules", "The rules of this server").addLabelComponents(writing("rules", "The rules", { long: true, max: 3800, optional: true, value: getSettings().rules || rulesText(), hint: "Leave it empty to go back to the ones I wrote." }));
};

export const setup: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("setup")
        .setDescription("Admins: let Skeets set this server up")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand((s) => s.setName("everything").setDescription("Post the welcome, the rules, the guide and the role menus, each in its own channel"))
        .addSubcommand((s) =>
          s
            .setName("rules")
            .setDescription("Post the rules, and change their words")
            .addChannelOption((o) => o.setName("channel").setDescription("Leave empty for the rules channel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
        )
        .addSubcommand((s) =>
          s
            .setName("guide")
            .setDescription("Post a guide to how everything works, with a button for each topic")
            .addChannelOption((o) => o.setName("channel").setDescription("Leave empty for the guide channel").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
        )
        .addSubcommand((s) =>
          s
            .setName("channels")
            .setDescription("Check what Skeets can see, and tell him where to post")
            .addStringOption((o) => o.setName("post").setDescription("Choose the channel for…").addChoices((Object.keys(USES) as Use[]).map((u) => ({ name: USES[u].label, value: u }))))
            .addChannelOption((o) => o.setName("channel").setDescription("…and which one it is").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
            .addStringOption((o) => o.setName("news-ping").setDescription("Who gets pinged for news").addChoices({ name: "Nobody", value: "nobody" }, { name: "Everyone online (@here)", value: "here" }, { name: "The Event pings role", value: "events" }, { name: "The Player role, so everyone who used /link", value: "players" }))
            .addChannelOption((o) => o.setName("keep-open").setDescription("Stop threads in this channel from closing by themselves. Choose it again to undo").addChannelTypes(ChannelType.GuildText, ChannelType.GuildForum))
            .addStringOption((o) => o.setName("time-zone").setDescription("The one your events are in").setAutocomplete(true)),
        ),
      complete: async (i) => zoneChoices(i.options.getFocused()),
      actions: {
        everything: act({
          who: "anyone",
          run: async (i) => {
            if (!runsServer(i)) return NOT_YOURS;
            const done: Awaited<ReturnType<typeof put>>[] = [];
            for (const place of Object.keys(PLACES) as Place[]) done.push(await put(place));
            const left = (await report()).checks.filter((c) => !c.ok).length;
            const all = done.every((d) => d.ok);
            return {
              embeds: [
                embed(all ? "Everything is in place" : "Almost there", all ? COLOR.green : COLOR.gold).setDescription(
                  stack([...done.map((d) => d.line), "\nUse this again whenever you like. I update what is there instead of posting it twice. If you posted your own rules or welcome by hand, you can delete those now.", ...(left ? [`\nFor my own posts I still need ${count(left, "thing")}. \`/setup channels\` lists them.`] : [])]),
                ),
              ],
              components: [row(REWORD.rules, REWORD.welcome)],
            };
          },
        }),
        rules: act({
          who: "anyone",
          run: async (i) => {
            if (!runsServer(i)) return NOT_YOURS;
            const { ok, line } = await put("rules", i.options.getChannel("channel") as GuildTextBasedChannel | null);
            return { content: `${line}${ok ? "\n\nChange the words whenever you like, and the message there changes with them." : ""}`, components: [row(REWORD.rules)] };
          },
        }),
        guide: act({
          who: "anyone",
          run: async (i) => {
            if (!runsServer(i)) return NOT_YOURS;
            const { ok, line } = await put("guide", i.options.getChannel("channel") as GuildTextBasedChannel | null);
            return `${line}${ok ? "\n\nEach button answers only the person who presses it, so the channel stays tidy." : ""}`;
          },
        }),
        channels: act({
          who: "anyone",
          run: async (i) => {
            if (!runsServer(i)) return NOT_YOURS;
            const use = i.options.getString("post") as Use | null;
            const channel = i.options.getChannel("channel");
            if (Boolean(use) !== Boolean(channel)) return "Fill in both “post” and “channel”, so I know what goes where.";
            const patch: Partial<Settings> = {};
            const { channels, keepOpen } = getSettings();
            if (use && channel) patch.channels = { ...channels, [use]: channel.id };
            const newsPing = i.options.getString("news-ping") as Settings["newsPing"] | null;
            if (newsPing) patch.newsPing = newsPing;
            const open = i.options.getChannel("keep-open");
            if (open) patch.keepOpen = keepOpen.includes(open.id) ? keepOpen.filter((id) => id !== open.id) : [...keepOpen, open.id];
            const zone = i.options.getString("time-zone");
            if (zone && !knownZone(zone)) return "I do not know that time zone. Pick one from the list as you type.";
            if (zone) patch.zone = zone;
            if (Object.keys(patch).length) await saveSettings(patch);
            wake();
            return channelsCard();
          },
        }),
      },
    },
  ],
  presses: { "setup:words": { who: "anyone", form: rulesWords } },
  forms: {
    "setup:rules": {
      who: "anyone",
      run: async (i) => {
        if (!(await mayPost(i))) return voice.notMod;
        const words = i.fields.getTextInputValue("rules").trim();
        await saveSettings({ rules: words === rulesText() ? null : words || null });
        await refresh("rules");
        return { ...rulesCard(), content: getSettings().rulesAt ? "Saved, and changed in the channel too. This is how they look now:" : "Saved. Post them with `/setup rules`. This is how they look:" };
      },
    },
  },
};
