import { SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { directory, placeName } from "../../atlas/directory";
import { happeningOn } from "../../atlas/happening";
import { moveTo } from "../../atlas/presence";
import { personCard, placeDetail } from "../../atlas/view";
import { act, characterChoices, findCharacter, type Module } from "../ask";
import { findPlace, happeningLine, personFound, placeChoicesFor, placeFound } from "../atlas";
import { at, calledBy, COLOR, embed, link, row } from "../cards";
import { plain, stack } from "../text";

const share = "Let everyone in the channel see the answer";

/** The Atlas: every phone leaves a light, and Skeets reads them. */
export const atlas: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("atlas")
        .setDescription("Where everybody is, and what is going on there")
        .addSubcommand((s) => s.setName("where").setDescription("Find a character").addStringOption((o) => o.setName("character").setDescription("Whom you are looking for").setRequired(true).setAutocomplete(true)).addBooleanOption((o) => o.setName("share").setDescription(share)))
        .addSubcommand((s) => s.setName("place").setDescription("Who is in a place, and who holds it").addStringOption((o) => o.setName("place").setDescription("Which one").setRequired(true).setAutocomplete(true)).addBooleanOption((o) => o.setName("share").setDescription(share)))
        .addSubcommand((s) => s.setName("now").setDescription("What is happening in the world right now").addBooleanOption((o) => o.setName("share").setDescription(share)))
        .addSubcommand((s) =>
          s
            .setName("move")
            .setDescription("Take one of your characters somewhere")
            .addStringOption((o) => o.setName("character").setDescription("Which of yours").setRequired(true).setAutocomplete(true))
            .addStringOption((o) => o.setName("place").setDescription("Where they are now").setRequired(true).setAutocomplete(true)),
        ),
      complete: (i, viewer) => {
        const { name, value } = i.options.getFocused(true);
        if (name === "place") return placeChoicesFor(value);
        return characterChoices(viewer, value, i.options.getSubcommand() === "move" ? "ready" : "all");
      },
      actions: {
        where: act({
          who: "anyone",
          run: async (i, viewer) => {
            const found = await findCharacter(viewer, i.options.getString("character", true), "all");
            const card = await personCard(found.id);
            if (!card) throw new ApiError(404, `${plain(calledBy(found))} is not in play, so there is no phone to follow.`);
            return personFound(card);
          },
        }),
        place: act({
          who: "anyone",
          run: async (i) => {
            const place = await findPlace(i.options.getString("place", true));
            return placeFound((await placeDetail(place.id, null))!);
          },
        }),
        now: act({
          who: "anyone",
          run: async () => {
            const [dir, all] = await Promise.all([directory(), happeningOn("earth")]);
            const lines = all.slice(0, 12).map((h) => happeningLine(h, placeName(dir, h.placeId)));
            const e = embed("Happening now").setURL(at("/maps")).setAuthor({ name: "The Atlas" }).setDescription(lines.length ? stack(lines, 3500) : "It is quiet out there. Suspiciously so.");
            if (all.length > lines.length) e.setFooter({ text: `and ${all.length - lines.length} more` });
            return { embeds: [e], components: [row(link("/maps", "Open the Atlas"))] };
          },
        }),
        move: act({
          who: "member",
          run: async (i, viewer) => {
            // By the name everybody knows: nobody is to read on Discord who is behind the mask.
            const found = await findCharacter(viewer, i.options.getString("character", true), "ready");
            const id = found.id;
            const place = await findPlace(i.options.getString("place", true));
            await moveTo(viewer!, id, { regionId: place.id });
            const where = placeName(await directory(), place.id)!;
            return { embeds: [embed(`${plain(calledBy(found))} is in ${plain(where)}`, COLOR.green).setURL(at(`/maps?who=${id}`)).setDescription("The map says so too, from now on.")], components: [row(link(`/maps?who=${id}`, "Show them on the map"))] };
          },
        }),
      },
    },
  ],
};
