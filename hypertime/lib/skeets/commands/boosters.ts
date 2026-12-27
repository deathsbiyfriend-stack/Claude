import { ChannelType, SlashCommandBuilder } from "discord.js";
import { GRACE_DAYS, tierInfo, tierName } from "../../boosters/perks";
import { myBoost } from "../../boosters/overview";
import { db } from "../../db";
import { act, admitAdmin, type Module } from "../ask";
import { COLOR, embed, link, row } from "../cards";
import { backers, giveThanks, patronsCard, placesCard, settlePlaces } from "../boosters";
import { guild } from "../home";
import { lacking } from "../team-setup";
import { count } from "../text";
import { voice } from "../voice";

const day = (d: Date) => `<t:${Math.floor(d.getTime() / 1000)}:D>`;
const month = (period: string) => new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export const boosterCommands: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("boosters")
        .setDescription("The people who boost this server, and what they get for it")
        .addSubcommand((s) => s.setName("list").setDescription("Everybody who boosts the server").addBooleanOption((o) => o.setName("share").setDescription("Let everyone in the channel see the answer")))
        .addSubcommand((s) => s.setName("me").setDescription("Your tier, when it ends, and the coins it brought you"))
        .addSubcommand((s) => s.setName("thanks").setDescription("Moderators: post the monthly thank-you now"))
        .addSubcommand((s) =>
          s
            .setName("setup")
            .setDescription("Admins: make the booster roles and their private channel. What is there already is kept")
            .addChannelOption((o) => o.setName("channel").setDescription("To use a channel you already have").addChannelTypes(ChannelType.GuildText)),
        ),
      actions: {
        list: act({ who: "anyone", run: async () => patronsCard(await backers()) }),
        me: act({
          who: "anyone",
          run: async (i, viewer) => {
            const boost = await db.booster.findUnique({ where: { discordId: i.user.id }, select: { boosts: true } });
            if (!viewer) return boost?.boosts ? "Thank you for boosting. Your perks are waiting on the forum, but I do not know who you are there yet. Run `/link` and they turn on by themselves." : voice.unlinked;
            const mine = await myBoost(viewer);
            const links = row(link("/boost", mine.tier > 0 ? "See your perks" : "What boosting brings"));
            if (mine.tier === 0) return { embeds: [embed("You are not boosting right now", COLOR.quiet).setDescription("Boost this server and your perks turn on within a few minutes. It never makes a character stronger, but it does make them shine.")], components: [links] };
            const e = embed(`You are a Booster ${tierName(mine.tier)}`).setDescription(
              mine.endsAt
                ? `Your boost has ended. Your perks stay until ${day(mine.endsAt)}. Boost again before then and nothing changes.`
                : mine.boosts > 0
                  ? `Since ${day(mine.since!)}. If you ever stop, everything stays for ${GRACE_DAYS} more days.`
                  : `Staff lent you this tier${mine.giftUntil ? ` until ${day(mine.giftUntil)}` : ""}. It brings everything except the coins.`,
            );
            if (mine.boosts > 0) e.addFields({ name: "Boosts I count", value: String(mine.boosts), inline: true }, { name: "Every month", value: `${tierInfo(mine.tier).stipend} coins`, inline: true });
            if (mine.stipends.length) e.addFields({ name: "Coins so far", value: mine.stipends.map((s) => `${month(s.period)}: ${s.coins}`).join("\n") });
            return { embeds: [e], components: [links] };
          },
        }),
        thanks: act({ who: "mod", run: async () => (await giveThanks()) ?? "Posted where your announcements go. I meant every word." }),
        setup: act({
          who: "anyone",
          run: async (i) => {
            await admitAdmin(i);
            const missing = lacking(guild()!);
            if (missing.length > 0) return `Give the Skeets role **${missing.join("** and **")}** first. It is in Server Settings, Roles, Skeets, Permissions. I changed nothing.`;
            const chosen = i.options.getChannel("channel");
            const channel = chosen ? guild()!.channels.cache.get(chosen.id) : undefined;
            const done = await settlePlaces({ all: true, remake: true, ...(channel?.isTextBased() && { channel }) });
            const list = await backers();
            const strangers = list.filter((b) => !b.name).length;
            const e = placesCard(done);
            if (list.length > 0) e.setFooter({ text: `${count(list.length, "person boosts", "people boost")} the server${strangers ? `, and ${strangers} of them ${strangers === 1 ? "has" : "have"} not used /link yet` : ""}.` });
            return { embeds: [e] };
          },
        }),
      },
    },
  ],
};
