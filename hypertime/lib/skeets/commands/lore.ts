import { SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { retrieveForQuestion, searchEntries } from "../../codex";
import { db } from "../../db";
import { takeToken } from "../../rate-limit";
import { askSchema } from "../../schemas";
import { siteUrl } from "../../site-url";
import { act, choice, findCharacter, type Module } from "../ask";
import { at, calledBy, COLOR, embed, link, row, withPicture, type Card } from "../cards";
import { getSettings, saveSettings } from "../home";
import { BadRoll, newSeed, roll, showWorking } from "../dice";
import { attributeNamed, clip, plain, stack, toDiscord } from "../text";
import { voice } from "../voice";

const share = "Let everyone in the channel see the answer";
const KIND: Record<string, string> = { CONCEPT: "Concept", CHARACTER: "Character", LOCATION: "Place", TEAM: "Team" };

type Entry = { id: string; title: string; category: string; summary: string; imageUrl: string | null; annotation?: string | null };

function entryCard(e: Entry, more: { id: string; title: string }[] = []): Card {
  const card = embed(plain(e.title), COLOR.blue).setURL(at(`/codex/${e.id}`)).setAuthor({ name: KIND[e.category] ?? "Codex" }).setDescription(clip(toDiscord(e.summary, siteUrl()), 1800) || "Open the entry to read it.");
  if (e.annotation) card.addFields({ name: "House ruling", value: clip(toDiscord(e.annotation, siteUrl()), 1024) });
  if (more.length) card.addFields({ name: "Also in my databanks", value: stack(more.map((m) => `[${plain(m.title)}](${at(`/codex/${m.id}`)})`), 1024) });
  return { embeds: [withPicture(card, e.imageUrl)], components: [row(link(`/codex/${e.id}`, "Read the full entry"))] };
}

const NOTHING = "Nothing in my databanks covers that. A moderator can import it from the DC Database.";

const entry = (id: string) => db.codexEntry.findFirstOrThrow({ where: { id, moderationStatus: "APPROVED" }, select: { id: true, title: true, category: true, summary: true, imageUrl: true, annotation: true } });

export const lore: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("codex")
        .setDescription("Look something up in the forum’s Codex")
        .addSubcommand((s) => s.setName("search").setDescription("Find an entry").addStringOption((o) => o.setName("for").setDescription("A person, place, team or idea").setRequired(true).setMaxLength(100).setAutocomplete(true)).addBooleanOption((o) => o.setName("share").setDescription(share)))
        .addSubcommand((s) => s.setName("random").setDescription("Something you did not know you wanted to know").addBooleanOption((o) => o.setName("share").setDescription(share))),
      complete: async (i) => (await db.codexEntry.findMany({ where: { moderationStatus: "APPROVED", title: { contains: i.options.getFocused(), mode: "insensitive" } }, orderBy: { title: "asc" }, take: 25, select: { title: true } })).map((e) => choice(e.title, e.title)),
      actions: {
        search: act({
          who: "anyone",
          run: async (i) => {
            const [first, ...more] = await searchEntries(i.options.getString("for", true), { limit: 6 });
            return first ? entryCard(await entry(first.id), more) : NOTHING;
          },
        }),
        random: act({
          who: "anyone",
          run: async () => {
            const where = { moderationStatus: "APPROVED" as const };
            const total = await db.codexEntry.count({ where });
            if (total === 0) return NOTHING;
            const [pick] = await db.codexEntry.findMany({ where, orderBy: { id: "asc" }, skip: Math.floor(Math.random() * total), take: 1, select: { id: true } });
            return entryCard(await entry(pick.id));
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("ask").setDescription("Ask Skeets about the lore").addStringOption((o) => o.setName("question").setDescription("In plain words").setRequired(true).setMinLength(5).setMaxLength(400)).addBooleanOption((o) => o.setName("share").setDescription(share)),
      actions: {
        "": act({
          who: "member",
          run: async (i, viewer) => {
            const { question } = askSchema.parse({ question: i.options.getString("question", true) });
            // Loaded only where it is switched on. The library behind it takes up memory a small server can use.
            const oracle = process.env.ANTHROPIC_API_KEY ? await import("../../oracle") : null;
            if (!oracle) {
              const found = await retrieveForQuestion(question, 3);
              if (found.length === 0) return NOTHING;
              return { embeds: [embed(clip(plain(question), 250), COLOR.blue).setDescription(`I cannot put it in my own words, because the oracle is switched off. These entries should have the answer:\n\n${found.map((f) => `**[${plain(f.title)}](${at(`/codex/${f.id}`)})**`).join("\n")}`)] };
            }
            // The same allowance as on the website, because each question costs the forum money.
            if (!takeToken(`ask:${viewer.id}`, 15, 60 * 60_000)) throw new ApiError(429, "That is fifteen questions this hour. My databanks are vast, but the electricity bill is real. Try again in a little while.");
            const { segments, sources } = await oracle.askCodex(question);
            const answer = segments.map((s) => `${toDiscord(s.text, siteUrl())}${s.sources.map((n) => ` [\\[${n + 1}\\]](${at(`/codex/${sources[n].id}`)})`).join("")}`).join("");
            const e = embed(clip(plain(question), 250), COLOR.blue).setAuthor({ name: "Accessing databanks" }).setDescription(clip(answer, 3900));
            if (sources.length) e.addFields({ name: "From the Codex", value: stack(sources.map((s, n) => `${n + 1}. [${plain(s.title)}](${at(`/codex/${s.id}`)})`), 1024) });
            return { embeds: [e] };
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName("wiki")
        .setDescription("Pages worth keeping close")
        .addSubcommand((s) => s.setName("show").setDescription("Link one of the saved pages").addStringOption((o) => o.setName("page").setDescription("Which one. Leave empty for the whole list").setAutocomplete(true)).addBooleanOption((o) => o.setName("share").setDescription(share)))
        .addSubcommand((s) => s.setName("save").setDescription("Moderators: save a page").addStringOption((o) => o.setName("name").setDescription("Such as Speed Force").setRequired(true).setMinLength(2).setMaxLength(60)).addStringOption((o) => o.setName("link").setDescription("The full address, starting with https://").setRequired(true).setMaxLength(400)))
        .addSubcommand((s) => s.setName("remove").setDescription("Moderators: take a page off the list").addStringOption((o) => o.setName("page").setDescription("Which one").setRequired(true).setAutocomplete(true))),
      complete: async (i) => Object.keys(getSettings().wiki).filter((n) => n.toLowerCase().includes(i.options.getFocused().toLowerCase())).sort().slice(0, 25).map((n) => choice(n, n)),
      actions: {
        show: act({
          who: "anyone",
          run: async (i) => {
            const { wiki } = getSettings();
            const names = Object.keys(wiki).sort();
            const typed = i.options.getString("page");
            if (names.length === 0) return "No pages have been saved yet. A moderator can add one with `/wiki save`.";
            if (!typed) return { embeds: [embed("Saved pages", COLOR.blue).setDescription(stack(names.map((n) => `[${plain(n)}](${wiki[n]})`)))] };
            const name = names.find((n) => n.toLowerCase() === typed.toLowerCase()) ?? names.find((n) => n.toLowerCase().includes(typed.toLowerCase()));
            return name ? `**${plain(name)}**: ${wiki[name]}` : `“${clip(typed, 60)}” is not on the list. \`/wiki show\` has all of them.`;
          },
        }),
        save: act({
          who: "mod",
          run: async (i) => {
            const { wiki } = getSettings();
            const name = i.options.getString("name", true).trim();
            const url = URL.parse(i.options.getString("link", true).trim());
            if (url?.protocol !== "https:") throw new ApiError(422, "That is not a full address. It has to start with https://");
            if (!(name in wiki) && Object.keys(wiki).length >= 60) throw new ApiError(409, "Sixty pages is as many as I can keep to hand. Remove one first.");
            await saveSettings({ wiki: { ...wiki, [name]: url.href.replace(/\)/g, "%29") } });
            return `Saved **${plain(name)}**. Anyone can bring it up with \`/wiki show\`.`;
          },
        }),
        remove: act({
          who: "mod",
          run: async (i) => {
            const { [i.options.getString("page", true)]: gone, ...wiki } = getSettings().wiki;
            if (!gone) return "That page is not on the list.";
            await saveSettings({ wiki });
            return "Removed.";
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName("roll")
        .setDescription("Dice for the scenes that need them. Everyone sees the result")
        .addStringOption((o) => o.setName("dice").setDescription("2d6+3, d20 adv, 4d6kh3, 3d6! or an attribute such as strength").setRequired(true).setMaxLength(80))
        .addStringOption((o) => o.setName("for").setDescription("What it decides").setMaxLength(200))
        .addStringOption((o) => o.setName("seed").setDescription("Check an earlier roll by repeating its seed").setMaxLength(16)),
      actions: {
        "": act({
          who: "anyone",
          open: true,
          run: async (i, viewer) => {
            const typed = i.options.getString("dice", true);
            const again = i.options.getString("seed")?.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
            const wants = attributeNamed(typed.trim().toLowerCase());
            const words = typed.toLowerCase().match(/[a-z]+/g) ?? [];
            let who: { id: string; name: string; alias: string | null } | null = null;
            let stats: Record<string, number> | null = null;
            if (words.some(attributeNamed)) {
              if (!viewer) throw new ApiError(401, voice.unlinked);
              who = await findCharacter(viewer, null, "played");
              stats = await db.characterStats.findUniqueOrThrow({ where: { characterId: who.id }, select: { strength: true, speed: true, intelligence: true, durability: true, energy: true, combat: true } });
            }
            try {
              const r = roll(wants ? `d20+${wants}` : typed, again || newSeed(), (word) => (stats && attributeNamed(word) ? stats[attributeNamed(word)!] : null));
              const single = r.parts[0].dice && r.parts.length === 1 && r.parts[0].dice.filter((d) => d.kept).length === 1 ? Number(r.parts[0].label.match(/d(\d+)/)?.[1]) || null : null;
              const what = i.options.getString("for");
              return {
                embeds: [
                  embed(String(r.total), again ? COLOR.quiet : COLOR.gold)
                    .setAuthor({ name: `${who ? calledBy(who) : i.user.displayName}${again ? " checked an earlier roll" : " rolled"}` })
                    .setDescription([what && `**${plain(what)}**`, clip(showWorking(r), 3000), !again && voice.roll(r.total, single)].filter(Boolean).join("\n"))
                    .setFooter({ text: `Seed ${r.seed}. The same dice with the same seed always give this result.` }),
                ],
              };
            } catch (error) {
              if (error instanceof BadRoll) throw new ApiError(422, error.message);
              throw error;
            }
          },
        }),
      },
    },
  ],
};
