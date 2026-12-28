import { SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { db } from "../../db";
import { eventSchema } from "../../schemas";
import { addEvent } from "../../timeline/events";
import { getStream, listEras, presentDay } from "../../timeline/read";
import { years, type StreamEra } from "../../timeline/stream";
import { act, choice, form, menu, writing, type Module } from "../ask";
import { at, embed, hex, link, row } from "../cards";
import { clip, count, plain, stack } from "../text";
import { voice } from "../voice";

/** What a Discord form can hold. The website takes longer ones. */
const FORM_LIMIT = 4000;
const NONE = "none";

const eraChoices = async (q: string) => (await listEras()).filter((e) => `${e.name} ${years(e)}`.toLowerCase().includes(q.trim().toLowerCase())).map((e) => choice(`${e.name}, years ${years(e)}`, e.id));

/** By what was picked from the list, by its number, or by its name. */
async function findEra(text: string): Promise<StreamEra> {
  const typed = text.trim().toLowerCase();
  const eras = await listEras();
  const found = eras.find((e) => e.id === typed || String(e.order) === typed || e.name.toLowerCase() === typed) ?? eras.find((e) => e.name.toLowerCase().includes(typed));
  if (!found) throw new ApiError(404, `There is no era called “${clip(plain(text), 60)}”. There are ${eras.map((e) => e.name).join(", ")}.`);
  return found;
}

/** The latest events of the main stream, in order, as places to put a new one after. */
const nearby = async (eraId?: string) =>
  (await db.timelineEvent.findMany({ where: { moderationStatus: "APPROVED", branchId: null, type: { not: "FLASHPOINT" }, eraId }, orderBy: [{ era: { order: "desc" } }, { sortOrder: "desc" }], take: 23, select: { id: true, title: true, era: { select: { name: true } } } })).reverse();

const mark = (type: string) => (type === "FIXED_POINT" ? "⭐ " : "");

export const timeline: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("timeline")
        .setDescription("The history of this world, written by its players")
        .addSubcommand((s) => s.setName("now").setDescription("Where history stands today"))
        .addSubcommand((s) => s.setName("add").setDescription("Write an event into history").addStringOption((o) => o.setName("era").setDescription("When it happens. You can still change it in the form").setAutocomplete(true)))
        .addSubcommand((s) => s.setName("era").setDescription("Look at one part of history").addStringOption((o) => o.setName("name").setDescription("Which one").setRequired(true).setAutocomplete(true))),
      complete: (i) => eraChoices(i.options.getFocused()),
      actions: {
        now: act({
          who: "anyone",
          run: async () => {
            const { era, fixedPoints, latest } = await presentDay();
            const e = embed(`${plain(era.name)}, years ${years(era)}`)
              .setURL(at("/timeline#now"))
              .setAuthor({ name: "The Time Stream" })
              .setDescription(plain(era.description))
              .addFields(
                { name: "Fixed Points", value: fixedPoints === 0 ? "None. Nothing is certain yet." : `⭐ ${fixedPoints}`, inline: true },
                { name: "Latest event", value: latest ? `**[${plain(latest.title)}](${at(`/timeline#event-${latest.id}`)})**\n${plain(latest.era.name)}, written by ${plain(latest.author.username)}` : "No events yet.", inline: true },
              );
            return { embeds: [e], components: [row(link("/timeline", "Open the Time Stream"), link("/timeline?add=1", "Add an event"))] };
          },
        }),
        era: act({
          who: "anyone",
          run: async (i) => {
            const era = await findEra(i.options.getString("name", true));
            const { events, faces } = await getStream(null);
            const here = events.filter((e) => e.eraId === era.id && !e.branchId);
            const lines = here.slice(-10).map((e) => {
              const who = e.characterIds.slice(0, 3).map((id) => plain(faces[id].name));
              return `${mark(e.type)}**[${plain(e.title)}](${at(`/timeline#event-${e.id}`)})**${e.dateLabel ? `, ${plain(e.dateLabel)}` : ""}${who.length ? `\n${who.join(", ")}` : ""}`;
            });
            const e = embed(`${plain(era.name)}, years ${years(era)}`, hex(era.color))
              .setURL(at(`/timeline#era-${era.order}`))
              .setAuthor({ name: "The Time Stream" })
              .setDescription(`*${plain(era.description)}*\n\n${lines.length ? stack(lines, 3000) : "Nobody has written this part of history yet."}`);
            if (here.length > lines.length) e.setFooter({ text: `The latest ${lines.length} of ${count(here.length, "event")}` });
            return { embeds: [e], components: [row(link(`/timeline#era-${era.order}`, "Open this era"))] };
          },
        }),
        add: act({
          who: "member",
          form: async (i) => {
            const typed = i.options.getString("era");
            const [eras, chosen] = await Promise.all([listEras(), typed ? findEra(typed) : null]);
            const [events, teams] = await Promise.all([nearby(chosen?.id), db.faction.findMany({ orderBy: { name: "asc" }, take: 24, select: { slug: true, name: true } })]);
            const places = [
              { label: "At the end of the era", value: "end" },
              { label: "At the start of the era", value: "start" },
              ...events.map((e) => ({ label: `After ${plain(e.title)}`.slice(0, 98 - e.era.name.length) + ` (${e.era.name})`, value: e.id })),
            ];
            return form("timeline:add", "Write an event into history").addLabelComponents(
              writing("title", "Title", { min: 3, max: 120 }),
              writing("description", "What happened", { long: true, min: 10, max: FORM_LIMIT, hint: "Up to 4,000 characters. For longer ones, use the website." }),
              menu("era", "Era", eras.map((e) => ({ label: `${e.name}, years ${years(e)}`, value: e.id })), (chosen ?? eras.at(-1))?.id),
              menu("place", "Position", places, "end").setDescription("After an event means in that event’s own era."),
              menu("faction", "Faction", [{ label: "None", value: NONE }, ...teams.map((t) => ({ label: t.name, value: t.slug }))], NONE),
            );
          },
        }),
      },
    },
  ],
  forms: {
    "timeline:add": {
      who: "member",
      run: async (i, _, viewer) => {
        const picked = (id: string) => i.fields.getStringSelectValues(id)[0];
        const [place, faction] = [picked("place"), picked("faction")];
        let eraId = picked("era");
        let spot: { reference: string; direction: "before" | "after" } = { reference: "end", direction: "after" };
        if (place === "start") {
          const first = await db.timelineEvent.findFirst({ where: { eraId, branchId: null, moderationStatus: "APPROVED" }, orderBy: { sortOrder: "asc" }, select: { id: true } });
          if (first) spot = { reference: first.id, direction: "before" };
        } else if (place !== "end") {
          // The event can be gone since the form was opened. Then the end of the era they chose is the next best.
          const after = await db.timelineEvent.findUnique({ where: { id: place }, select: { eraId: true } });
          if (after) {
            eraId = after.eraId;
            spot = { reference: place, direction: "after" };
          }
        }
        const made = await addEvent(viewer, eventSchema.parse({ title: i.fields.getTextInputValue("title"), description: i.fields.getTextInputValue("description"), eraId, faction: faction === NONE ? null : faction, ...spot }));
        const words = made.status === "APPROVED" ? `${voice.history()} It is on the Time Stream, in **${plain(made.era)}**.` : `${voice.history()} It is with the moderators now, for **${plain(made.era)}**. Until they approve it, only you can see it.`;
        return { content: `${words}\nOn the website you can add your characters, the thread it happened in, and what caused it.`, components: [row(link(`/timeline#event-${made.id}`, "Open it"))] };
      },
    },
  },
};
