import { GuildScheduledEventEntityType, GuildScheduledEventPrivacyLevel, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { createThread } from "../../forum";
import { decideImmunity } from "../../immunity";
import { review } from "../../moderation";
import { db } from "../../db";
import { scaleName } from "../../scale/rules";
import { decideScale } from "../../scale/setting";
import { immunityDecisionSchema, reviewSchema, threadSchema } from "../../schemas";
import { siteUrl } from "../../site-url";
import { act, boardChoices, characterChoices, findBoard, findCharacter, form, writing, zoneChoices, type Module } from "../ask";
import { button, link, row } from "../cards";
import { channelFor, getSettings, guild, ping, PINGS } from "../home";
import { plain } from "../text";
import { voice } from "../voice";
import { BadDate, readWhen } from "../when";

const hideButton = (id: string) => button(`rv:hide:${id}`, "Hide the comment again");
const showButton = (id: string) => button(`rv:show:${id}`, "Show this comment in the thread");

/** Codex drafts cannot be edited while they wait, so there is nothing to compare. */
/** What they were asking for on the card somebody pressed. If they have asked for something else since, that card is an old one. */
async function askedFor(id: string, seen: string) {
  const c = await db.character.findUnique({ where: { id }, select: { scaleAsk: true, scaleAskAt: true } });
  if (c?.scaleAsk == null || c.scaleAskAt?.getTime() !== Number(seen)) throw new ApiError(409, "Somebody got to this one first, or it has changed since. Look at the newest card.");
  return c.scaleAsk;
}
const whenSeen = (type: string, seen: string) => (type === "CODEX" ? undefined : new Date(Number(seen)));

/** What the decision brought whoever made it. */
const paid = (done: object) => ("coins" in done && done.coins ? ` You earned **${done.coins} coins**.` : "");

export const staff: Module = {
  commands: [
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
        return name === "board" ? boardChoices(value) : name === "as" ? (viewer ? characterChoices(viewer, value, "ready") : []) : zoneChoices(value);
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
        if (targetType === "IMMUNITY") {
          const done = await decideImmunity(viewer, targetId, { action: "GRANT" });
          return `${done.status === "ACTIVE" ? "Confirmed, two of two. They are on the registry." : "That is one yes. Somebody else has to give the second."}${paid(done)}`;
        }
        if (targetType === "SCALE") {
          const asked = await askedFor(targetId, seen);
          return `Granted. That is ${scaleName(asked)} from now on.${paid(await decideScale(viewer, targetId, { action: "GRANT", asked, reason: null }))}`;
        }
        return voice.approved() + paid(await review(viewer, reviewSchema.parse({ targetType, targetId, action: "APPROVE", seen: whenSeen(targetType, seen) })));
      },
    },
    "rv:deny": {
      who: "mod",
      form: async (_, [targetType, targetId, seen]) => form(`rv:deny:${targetType}:${targetId}:${seen}`, "Send it back").addLabelComponents(writing("comment", "What needs to change?", { long: true, min: 3, max: 2000, hint: "The author reads this, so be clear and kind." })),
    },
    // On messages from when posts were still reviewed here.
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
        if (targetType === "IMMUNITY") {
          return voice.denied() + paid(await decideImmunity(viewer, targetId, immunityDecisionSchema.parse({ action: "DENY", reason: i.fields.getTextInputValue("comment").slice(0, 500) })));
        }
        if (targetType === "SCALE")
          return voice.denied() + paid(await decideScale(viewer, targetId, { action: "DENY", asked: await askedFor(targetId, seen), reason: i.fields.getTextInputValue("comment").slice(0, 500) }));
        return voice.denied() + paid(await review(viewer, reviewSchema.parse({ targetType, targetId, action: "DENY", comment: i.fields.getTextInputValue("comment"), seen: whenSeen(targetType, seen) })));
      },
    },
  },
};
