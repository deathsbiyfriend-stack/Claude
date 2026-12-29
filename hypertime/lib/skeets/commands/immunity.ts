import { SlashCommandBuilder } from "discord.js";
import { immunityRoom, registry } from "../../immunity";
import { act, characterChoices, findCharacter, pageOf, turner, type Module, type Pages } from "../ask";
import { at, calledBy, embed, immunityWords, link, row } from "../cards";
import { count, plain, stack } from "../text";

async function list(page: number) {
  const [all, room] = await Promise.all([registry(), immunityRoom()]);
  const rows = all.filter((r) => r.status === "ACTIVE");
  const places = `${room.taken} of ${count(room.most, "place")} taken`;
  if (rows.length === 0) return { embeds: [embed("Nobody is immune to anything").setURL(at("/registry")).setDescription("A level playing field. Statistically, it will not last.").setFooter({ text: places })], components: [row(link("/registry", "Open the registry"))] };
  const { at: now, pages, items } = pageOf(rows, page, 10);
  return {
    embeds: [embed("The immunity registry").setURL(at("/registry")).setDescription(stack(items.map((r) => `**${plain(calledBy(r.character))}**, played by ${plain(r.character.user.username)}\n${immunityWords(r)}`))).setFooter({ text: places })],
    components: [row(link("/registry", "Open the registry")), ...turner("immunity", now, pages)],
  };
}

export const immunityPages: Pages = { immunity: (_, page) => list(page) };

export const immunity: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("immunity")
        .setDescription("Who is immune to something, and how to ask for it")
        .addSubcommand((s) => s.setName("list").setDescription("Everyone who has one").addBooleanOption((o) => o.setName("share").setDescription("Let everyone in the channel see the answer")))
        .addSubcommand((s) =>
          s
            .setName("request")
            .setDescription("Ask the moderators for one")
            .addStringOption((o) => o.setName("character").setDescription("Who it is for. Leave empty for your main").setAutocomplete(true)),
        ),
      complete: async (i, viewer) => (viewer ? characterChoices(viewer, i.options.getFocused(), "played") : []),
      actions: {
        list: act({ who: "anyone", run: () => list(1) }),
        request: act({
          who: "member",
          run: async (i, viewer) => {
            const c = await findCharacter(viewer, i.options.getString("character"), "played");
            const { most, taken } = await immunityRoom();
            return {
              embeds: [
                embed(`An immunity for ${plain(calledBy(c))}`).setDescription(
                  `These are rare, so here is the price before you ask.\n\n- One more weakness, to one particular thing\n- One of their two passive abilities\n- Two different moderators have to agree\n- Their name goes on the public registry\n\nNobody can be immune to kinetic damage. ${taken >= most ? "Every place is taken right now, so you would have to wait for one to open." : `${count(most - taken, "place is", "places are")} open.`}\n\nOpen their page and press **Ask for an immunity**.`,
                ),
              ],
              components: [row(link(`/characters/${c.id}`, "Open their page"))],
            };
          },
        }),
      },
    },
  ],
};
