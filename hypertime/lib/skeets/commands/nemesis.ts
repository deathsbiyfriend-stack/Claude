import { SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { db } from "../../db";
import { visibleThreads } from "../../forum";
import { watch } from "../../nemesis/fights";
import { nemesisOf } from "../../nemesis/nemesis";
import { bossTasks, nemesisPart } from "../../nemesis/read";
import { threat } from "../../nemesis/words";
import { ON_SHOW } from "../../npcs/filters";
import type { Viewer } from "../../roles";
import { act, choice, type Module } from "../ask";
import { boardLink, bossSelect, fileFields, freePlaces } from "../bosses";
import { at, calledBy, COLOR, embed, link, row, withPicture } from "../cards";
import { bar, clip, count, plain, stack } from "../text";

const known = { isNemesis: true, threatFile: { moderationStatus: "APPROVED" as const }, ...ON_SHOW };
const like = (q: string) => ({ contains: q.slice(0, 60), mode: "insensitive" as const });

async function findNemesis(text: string) {
  const byId = /^[0-9a-f-]{36}$/i.test(text) ? { id: text } : { OR: [{ name: like(text) }, { alias: like(text) }] };
  const found = await db.character.findFirst({ where: { AND: [known, byId] }, orderBy: { name: "asc" }, select: { id: true, name: true, alias: true, portraitUrl: true, user: { select: { username: true } } } });
  if (!found) throw new ApiError(404, `Nobody called “${clip(plain(text), 60)}” is a Nemesis. Pick one from the list as you type.`);
  return found;
}

/** What is open and what is going on, the ones with room first. */
async function fightsCard(viewer: Viewer | null) {
  const fights = await db.bossFight.findMany({ where: { outcome: null, encounter: { thread: visibleThreads(viewer) } }, orderBy: { createdAt: "desc" }, take: 20, select: bossSelect });
  const open = fights.filter((f) => !f.startedAt);
  const live = fights.filter((f) => f.startedAt);
  if (fights.length === 0) return { embeds: [embed("No boss fights right now", COLOR.quiet).setDescription("Every hero is off duty, and every Nemesis is planning something. Statistically, that will not last.")], components: [row(link("/nemesis", "Who is out there"))] };
  const e = embed("Boss fights", COLOR.red).setURL(at("/nemesis"));
  if (open.length)
    e.addFields({
      name: "Heroes needed",
      value: stack(open.map((f) => `**[${plain(f.nemesisName)}](${at(boardLink(f.encounter.threadId))})**, ${threat(f.tier)}, by ${plain(f.owner.username)}\n${f.join === "INVITE" ? "By invitation" : freePlaces(f) > 0 ? `Room for ${freePlaces(f)} more` : "Everybody is here"}. ${plain(clip(f.encounter.thread.title, 80))}`), 1024),
    });
  if (live.length)
    e.addFields({
      name: "Going on now",
      value: stack(
        live.map((f) => {
          const boss = f.encounter.combatants.find((c) => c.characterId === f.nemesisId);
          return `**[${plain(f.nemesisName)}](${at(boardLink(f.encounter.threadId))})** against ${count(f.roster.filter((r) => r.status === "IN").length, "hero", "heroes")}\n${boss ? `${bar(boss.hp, boss.maxHp)} ${boss.hp}/${boss.maxHp} HP` : ""}`;
        }),
        1024,
      ),
    });
  return { embeds: [e], components: [row(link("/nemesis", "Open the Nemesis page"))] };
}

export const nemesis: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("nemesis")
        .setDescription("Boss fights: several heroes against one enemy, played by somebody here")
        .addSubcommand((s) => s.setName("fights").setDescription("Who needs heroes, and what is going on"))
        .addSubcommand((s) => s.setName("look").setDescription("Read somebody’s threat file").addStringOption((o) => o.setName("name").setDescription("Which Nemesis").setRequired(true).setAutocomplete(true)))
        .addSubcommand((s) => s.setName("mine").setDescription("Your own Nemesis, and the boss fights waiting for you")),
      complete: async (i) => {
        const q = i.options.getFocused().trim();
        const found = await db.character.findMany({ where: { AND: [known, q ? { OR: [{ name: like(q) }, { alias: like(q) }] } : {}] }, orderBy: { name: "asc" }, take: 25, select: { id: true, name: true, alias: true, user: { select: { username: true } } } });
        return found.map((c) => choice(`${calledBy(c)}, ${c.user.username}`, c.id));
      },
      actions: {
        fights: act({ who: "anyone", run: (_, viewer) => fightsCard(viewer) }),
        look: act({
          who: "anyone",
          run: async (i) => {
            const c = await findNemesis(i.options.getString("name", true));
            // As everybody sees them, whoever asks: an answer can be shown to the channel.
            const part = await nemesisPart(c.id, null);
            if (!part?.file) throw new ApiError(404, "Their threat file is not up right now.");
            const e = embed(plain(calledBy(c)), COLOR.red)
              .setURL(at(`/characters/${c.id}`))
              .setAuthor({ name: threat(part.file.tier) })
              .setDescription(`*${plain(clip(part.file.intro.replace(/\s+/g, " ").trim(), 900))}*\n\nPlayed by **${plain(c.user.username)}**. ${count(part.wins, "win")}, ${count(part.losses, "loss", "losses")}${part.unbroken ? ". Nobody has brought them down since" : ""}.`)
              .addFields(fileFields(part.file, part.arena, true));
            return { embeds: [withPicture(e, c.portraitUrl)], components: [row(link(`/characters/${c.id}`, "Open their page"), ...(part.fight ? [link(boardLink(part.fight.threadId), part.fight.lobby ? "Join the fight" : "Watch the fight")] : []))] };
          },
        }),
        mine: act({
          who: "linked",
          run: async (_, viewer) => {
            const [mine, tasks] = await Promise.all([nemesisOf(viewer.id), bossTasks(viewer)]);
            const todo = tasks.slice(0, 8).map((t) => `• **[${plain(t.title)}](${at(t.href)})**${t.detail ? `\n  ${plain(clip(t.detail, 200))}` : ""}`);
            if (!mine) return { embeds: [embed("You have no Nemesis yet", COLOR.quiet).setDescription([`Choose one of your characters or NPCs, and write down how they can be stopped. Then others team up against them.`, ...todo].join("\n\n"))], components: [row(link("/nemesis", "Choose your Nemesis"))] };
            const { character: c, status, fight, problems } = mine;
            const stands = fight ? "Their fight is open." : !mine.file ? "There is no threat file yet. They need one before their first fight." : status === "PENDING" ? "Their threat file is with the moderators." : status === "DENIED" ? `Their threat file was sent back${mine.modComment ? `: ${plain(clip(mine.modComment, 500))}` : "."}` : problems.length > 0 ? `Their threat file no longer fits their sheet: ${plain(problems[0].message)}` : "Their threat file is approved. You can open a fight whenever you like.";
            const next = fight ? link(boardLink(fight.threadId), "Go to the fight") : status === "APPROVED" && problems.length === 0 ? link("/nemesis/fights/new", "Open a fight") : link("/nemesis/build", mine.file ? "Change the threat file" : "Write the threat file");
            const e = embed(plain(c.name), COLOR.red)
              .setURL(at(`/characters/${c.id}`))
              .setAuthor({ name: "Your Nemesis" })
              .setDescription([`${count(c.wins, "win")}, ${count(c.losses, "loss", "losses")}. ${stands}`, ...todo].join("\n\n"));
            return { embeds: [withPicture(e, c.portraitUrl)], components: [row(next, link("/nemesis", "Every boss fight"))] };
          },
        }),
      },
    },
  ],
  presses: {
    "boss:watch": {
      who: "linked",
      tell: async (_, [id], viewer) => {
        const already = await db.bossWatch.count({ where: { fightId: id, userId: viewer.id } });
        await watch(viewer, id, already === 0);
        return already > 0 ? "As you wish. I will not mention this fight again." : "Noted. I will tell you when it begins, when it turns, and how it ends.";
      },
    },
  },
};
