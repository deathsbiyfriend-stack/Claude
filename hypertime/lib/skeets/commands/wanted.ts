import { SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { db } from "../../db";
import { nameKey } from "../../names";
import { wantedSchema } from "../../schemas";
import { addWanted, removeWanted, wantedList } from "../../wanted";
import { act, choice, pageOf, turner, type Module, type Pages } from "../ask";
import { at, COLOR, embed, link, row } from "../cards";
import { artFor } from "../menus";
import { clip, count, plain, stack } from "../text";

async function list(page: number) {
  const all = await wantedList();
  if (all.length === 0) return { embeds: [embed("Nobody is wanted yet").setDescription("Hoping somebody will play a certain character? `/wanted add` puts them on the list, and I tell you when it happens.")], components: [row(link("/wanted", "Open the list"))] };
  const { at: now, pages, items } = pageOf(all, page, 10);
  const lines = items.map((w) => {
    const note = w.wishes.find((wish) => wish.note)?.note;
    return `**${plain(w.name)}**, for ${w.wishes.slice(0, 4).map((wish) => plain(wish.user.username)).join(", ")}${w.wishes.length > 4 ? ` and ${w.wishes.length - 4} more` : ""}${note ? `\n> ${plain(clip(note, 200))}` : ""}`;
  });
  return { embeds: [embed(`${count(all.length, "character")} wanted`).setURL(at("/wanted")).setDescription(stack(lines)).setImage(artFor("wanted"))], components: [row(link("/wanted", "Play one of them")), ...turner("wanted", now, pages)] };
}

export const wantedPages: Pages = { wanted: (_, page) => list(page) };

export const wanted: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("wanted")
        .setDescription("Characters people hope somebody will play")
        .addSubcommand((s) =>
          s
            .setName("add")
            .setDescription("Put a character on the list, and hear about it when somebody plays them")
            .addStringOption((o) => o.setName("character").setDescription("A name, such as Raven").setRequired(true).setMinLength(2).setMaxLength(60))
            .addStringOption((o) => o.setName("why").setDescription("What you would like to write with them. Everyone can read this").setMaxLength(200)),
        )
        .addSubcommand((s) => s.setName("list").setDescription("See who is wanted").addBooleanOption((o) => o.setName("share").setDescription("Let everyone in the channel see the answer")))
        .addSubcommand((s) =>
          s
            .setName("remove")
            .setDescription("Take one of yours off the list")
            .addStringOption((o) => o.setName("character").setDescription("Which one").setRequired(true).setAutocomplete(true)),
        ),
      complete: async (i, viewer) => (viewer ? (await db.wantedCharacter.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "desc" } })).map((w) => choice(w.name, w.id)) : []),
      actions: {
        add: act({
          who: "member",
          run: async (i, viewer) => {
            const wish = wantedSchema.parse({ name: i.options.getString("character", true), note: i.options.getString("why") ?? undefined });
            await addWanted(viewer, wish);
            return { embeds: [embed(`${plain(wish.name)} is on the list`, COLOR.green).setDescription("I will message you when somebody plays them. They stay on the list for two months.")], components: [row(link("/wanted", "Open the list"))] };
          },
        }),
        list: act({ who: "anyone", run: () => list(1) }),
        remove: act({
          who: "linked",
          run: async (i, viewer) => {
            const typed = i.options.getString("character", true);
            const mine = await db.wantedCharacter.findMany({ where: { userId: viewer.id } });
            const wish = mine.find((w) => w.id === typed || w.key === nameKey(typed));
            if (!wish) throw new ApiError(404, `You have nobody called “${clip(typed, 60)}” on the list. Pick one as you type.`);
            await removeWanted(viewer, wish.id);
            return `**${plain(wish.name)}** is off the list. My databanks will miss them.`;
          },
        }),
      },
    },
  ],
  presses: {
    "wanted:too": {
      who: "member",
      tell: async (_, [key], viewer) => {
        const wish = await db.wantedCharacter.findFirst({ where: { key }, orderBy: { createdAt: "asc" } });
        if (!wish) return "Somebody took that one off the list just now.";
        if (await db.wantedCharacter.count({ where: { key, userId: viewer.id } })) return `You are already waiting for **${plain(wish.name)}**. So am I.`;
        await addWanted(viewer, { name: wish.name, note: undefined });
        return `Noted. I will message you when somebody plays **${plain(wish.name)}**. To say why you want them, use \`/wanted add\` with a note.`;
      },
    },
  },
};
