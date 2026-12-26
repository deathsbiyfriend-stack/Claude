import { ChannelType, GuildScheduledEventEntityType, GuildScheduledEventPrivacyLevel, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { createThread } from "../../forum";
import { review } from "../../moderation";
import { reviewSchema, threadSchema } from "../../schemas";
import { siteUrl } from "../../site-url";
import { act, boardChoices, characterChoices, choice, findBoard, findCharacter, form, writing, type Module } from "../ask";
import { button, COLOR, embed, link, row } from "../cards";
import { channelFor, getSettings, guild, ping, PINGS, report, saveSettings, USES, type Settings, type Use } from "../home";
import { wake } from "../relay";
import { plain, stack } from "../text";
import { voice } from "../voice";
import { BadDate, knownZone, readWhen } from "../when";

const hideButton = (id: string) => button(`rv:hide:${id}`, "Hide the comment again");
const showButton = (id: string) => button(`rv:show:${id}`, "Show this comment in the thread");

const COMMON = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto", "America/Sao_Paulo", "Europe/London", "Europe/Paris", "Europe/Berlin", "Africa/Lagos", "Asia/Kolkata", "Asia/Manila", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland", "UTC"];
const ALL = [...new Set([...COMMON, ...Intl.supportedValuesOf("timeZone")])];
const zones = (q: string) => {
  const want = q.toLowerCase().replace(/\s+/g, "_");
  return (want ? ALL.filter((z) => z.toLowerCase().includes(want)) : COMMON).slice(0, 25).map((z) => choice(z.replace(/_/g, " "), z));
};

const PINGED = { nobody: "Nobody is pinged for news.", here: "News pings everyone who is online.", events: "News pings the Event pings role." };

async function setupCard() {
  const { server, checks } = await report();
  const good = checks.filter((c) => c.ok);
  const bad = checks.filter((c) => !c.ok);
  const { newsPing, keepOpen, zone } = getSettings();
  const e = embed(bad.length ? "Almost there" : "All systems operational", bad.length ? COLOR.gold : COLOR.green).setDescription(
    stack([`Serving **${plain(server ?? "")}**.`, ...bad.map((c) => `\n⚠️ **${plain(c.label)}**\n${c.fix}`), good.length ? `\n${good.map((c) => `✅ ${plain(c.label)}`).join("\n")}` : ""]),
  );
  return { embeds: [e.addFields({ name: "Choices", value: `${PINGED[newsPing]}\nEvents use ${zone.replace(/_/g, " ")} time unless you say otherwise.${keepOpen.length ? `\nThreads stay open in ${keepOpen.map((id) => `<#${id}>`).join(", ")}.` : ""}` })] };
}

export const staff: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("setup")
        .setDescription("Admins: check what Skeets can see, and tell him where to post")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addStringOption((o) => o.setName("post").setDescription("Choose the channel for…").addChoices((Object.keys(USES) as Use[]).map((u) => ({ name: USES[u].label, value: u }))))
        .addChannelOption((o) => o.setName("channel").setDescription("…and which one it is").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
        .addStringOption((o) => o.setName("news-ping").setDescription("Who gets pinged for news").addChoices({ name: "Nobody", value: "nobody" }, { name: "Everyone online (@here)", value: "here" }, { name: "The Event pings role", value: "events" }))
        .addChannelOption((o) => o.setName("keep-open").setDescription("Stop threads in this channel from closing by themselves. Choose it again to undo").addChannelTypes(ChannelType.GuildText, ChannelType.GuildForum))
        .addStringOption((o) => o.setName("time-zone").setDescription("The one your events are in").setAutocomplete(true)),
      complete: async (i) => zones(i.options.getFocused()),
      actions: {
        "": act({
          who: "anyone",
          run: async (i) => {
            if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return "Only somebody who can manage this server may adjust my settings. Security protocol. I wrote it.";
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
            return setupCard();
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName("event")
        .setDescription("Moderators: schedule an event here and start its thread on the forum")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addStringOption((o) => o.setName("title").setDescription("What it is called").setRequired(true).setMinLength(4).setMaxLength(100))
        .addStringOption((o) => o.setName("day").setDescription("Friday, Jan 8 or 2027-01-08").setRequired(true).setMaxLength(30))
        .addStringOption((o) => o.setName("time").setDescription("8pm or 20:30").setRequired(true).setMaxLength(10))
        .addStringOption((o) => o.setName("about").setDescription("The hook, and who can join").setRequired(true).setMinLength(10).setMaxLength(900))
        .addStringOption((o) => o.setName("board").setDescription("Where its thread goes on the forum").setRequired(true).setAutocomplete(true))
        .addStringOption((o) => o.setName("as").setDescription("Who starts the thread, on a board that is in character").setAutocomplete(true))
        .addIntegerOption((o) => o.setName("hours").setDescription("How long it runs. Two if you leave it empty").setMinValue(1).setMaxValue(336))
        .addStringOption((o) => o.setName("time-zone").setDescription("Leave empty for the usual one").setAutocomplete(true)),
      complete: async (i, viewer) => {
        const { name, value } = i.options.getFocused(true);
        return name === "board" ? boardChoices(value) : name === "as" ? (viewer ? characterChoices(viewer, value, "ready") : []) : zones(value);
      },
      actions: {
        "": act({
          who: "mod",
          run: async (i, viewer) => {
            const g = guild()!;
            if (!g.members.me!.permissions.has(PermissionFlagsBits.CreateEvents)) throw new ApiError(403, "I am not allowed to create events yet. Give the Skeets role the Create Events permission.");
            const zone = i.options.getString("time-zone") ?? getSettings().zone;
            let start: Date;
            try {
              start = readWhen(i.options.getString("day", true), i.options.getString("time", true), zone);
            } catch (error) {
              throw error instanceof BadDate ? new ApiError(422, error.message) : error;
            }
            const title = i.options.getString("title", true);
            const about = i.options.getString("about", true);
            const as = i.options.getString("as");
            const when = new Intl.DateTimeFormat("en-US", { timeZone: zone, dateStyle: "full", timeStyle: "short" }).format(start);
            const input = threadSchema.parse({
              title,
              category: (await findBoard(i.options.getString("board", true))).slug,
              content: `**Starts ${when} (${zone.replace(/_/g, " ")})**\n\n${about}`,
              characterId: as ? (await findCharacter(viewer, as, "ready")).id : null,
            });
            const { id } = await createThread(viewer, input);
            const href = `/threads/${id}`;
            const where = siteUrl() + href;
            const event = await g.scheduledEvents
              .create({ name: title, description: about, scheduledStartTime: start, scheduledEndTime: new Date(start.getTime() + (i.options.getInteger("hours") ?? 2) * 60 * 60_000), privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly, entityType: GuildScheduledEventEntityType.External, entityMetadata: { location: where.length <= 100 ? where : siteUrl().slice(0, 100) }, reason: `Scheduled by ${viewer.username}` })
              .catch((error) => {
                console.error("Skeets could not create an event:", error);
                return null;
              });
            if (!event) return { content: "The thread is up, but Discord would not take the event. You can add it by hand from the server’s menu.", components: [row(link(href, "Open the thread"))] };
            const { channel } = channelFor("news");
            const call = ping(PINGS.events);
            await channel?.send({ content: `${call.text}**${plain(title)}** is on the calendar for <t:${Math.floor(start.getTime() / 1000)}:F>. ${voice.soon()}\n${event.url}`, allowedMentions: call.allowedMentions, components: [row(link(href, "Open the thread"))] });
            return { content: `Scheduled for <t:${Math.floor(start.getTime() / 1000)}:F>, in your own time. I will remind everyone an hour before.${channel ? "" : " There is no news channel I can post in, so I have not announced it."}`, components: [row(link(href, "Open the thread"))] };
          },
        }),
      },
    },
  ],
  presses: {
    "rv:approve": {
      who: "mod",
      tell: async (_, [targetType, targetId, seen], viewer) => {
        await review(viewer, reviewSchema.parse({ targetType, targetId, action: "APPROVE", seen: targetType === "CODEX" ? undefined : new Date(Number(seen)) }));
        return voice.approved();
      },
    },
    "rv:deny": {
      who: "mod",
      form: async (_, [targetType, targetId, seen]) => form(`rv:deny:${targetType}:${targetId}:${seen}`, "Send it back").addLabelComponents(writing("comment", "What needs to change?", { long: true, min: 3, max: 2000, hint: "The author reads this, so be clear and kind." })),
    },
    "rv:show": {
      who: "mod",
      run: async (i, [targetId], viewer) => {
        await review(viewer, reviewSchema.parse({ targetType: "POST", targetId, action: "RELEASE_COMMENT" }));
        return { components: [row(hideButton(targetId))] };
      },
    },
    "rv:hide": {
      who: "mod",
      run: async (i, [targetId], viewer) => {
        await review(viewer, reviewSchema.parse({ targetType: "POST", targetId, action: "HIDE_COMMENT" }));
        return { components: [row(showButton(targetId))] };
      },
    },
  },
  forms: {
    "rv:deny": {
      who: "mod",
      run: async (i, [targetType, targetId, seen], viewer) => {
        await review(viewer, reviewSchema.parse({ targetType, targetId, action: "DENY", comment: i.fields.getTextInputValue("comment"), seen: targetType === "CODEX" ? undefined : new Date(Number(seen)) }));
        return voice.denied();
      },
    },
  },
};
