import { SlashCommandBuilder } from "discord.js";
import { db } from "../../db";
import { REWARDS } from "../../writing-coins";
import { act, type Module } from "../ask";
import { COLOR, embed } from "../cards";
import { sight } from "../home";
import { linkFor } from "../invites";
import { clip, count, plain } from "../text";

const NAMES = 10;

export const invite: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("invite")
        .setDescription("Bring people here, and earn coins for it")
        .addSubcommand((s) => s.setName("link").setDescription("Your own invite link, and who came with it"))
        .addSubcommand((s) => s.setName("top").setDescription("Who has brought the most people here").addBooleanOption((o) => o.setName("share").setDescription("Let everyone in the channel see the answer"))),
      actions: {
        link: act({
          who: "anyone",
          run: async (i, viewer) => {
            const code = await linkFor(i.user);
            const guests = await db.discordInvite.findMany({ where: { inviterId: i.user.id }, orderBy: { createdAt: "desc" }, select: { name: true, coins: true, paidAt: true } });
            const paid = guests.reduce((sum, g) => sum + g.coins, 0);
            const held = guests.filter((g) => !g.paidAt).length * REWARDS.invited;
            const lines = [
              `Share this link. Everybody who joins with it brings you **${REWARDS.invited} coins**, once for each person. A link from Discord’s own Invite button counts just the same.`,
              guests.length === 0 ? "Nobody has come through you yet. History is patient." : `**${count(guests.length, "person has", "people have")}** come through you${paid > 0 ? `, which brought you **${count(paid, "coin")}**` : ""}. ${guests.length > 1 ? "The latest: " : "That was "}${guests.slice(0, NAMES).map((g) => plain(g.name)).join(", ")}.`,
              !viewer ? `${held > 0 ? `**${count(held, "coin")}** ${held === 1 ? "is" : "are"} waiting for you. ` : ""}Coins go to your account on the forum, so run \`/link\` to connect it.` : held > 0 && `**${count(held, "coin")}** more will be there within a minute.`,
              !sight.arrivals && "Discord does not tell me who joins right now, so I cannot count anybody yet. A moderator can see why under Admin, Discord, on the website.",
            ];
            return { content: `https://discord.gg/${code}`, embeds: [embed("Your invite link").setDescription(clip(lines.filter(Boolean).join("\n\n"), 4000))] };
          },
        }),
        top: act({
          who: "anyone",
          run: async () => {
            const best = await db.discordInvite.groupBy({ by: ["inviterId"], where: { inviterId: { not: null } }, _count: { memberId: true }, orderBy: [{ _count: { memberId: "desc" } }, { inviterId: "asc" }], take: NAMES });
            if (best.length === 0) return { embeds: [embed("Nobody has invited anybody yet", COLOR.quiet).setDescription("Get your own link with `/invite link` and be the first.")] };
            return { embeds: [embed("Who brought the most people").setDescription(best.map((b, n) => `**${n + 1}.** <@${b.inviterId}>, ${count(b._count.memberId, "person", "people")}`).join("\n")).setFooter({ text: "Get your own link with /invite link" })] };
          },
        }),
      },
    },
  ],
};
