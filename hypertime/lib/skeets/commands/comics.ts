import { SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { onShelf } from "../../comics/access";
import { LIVE, RUN_STATUS, RUN_TYPES } from "../../comics/kinds";
import { togglePull } from "../../comics/orders";
import { keepReading, longBox } from "../../comics/read";
import { db } from "../../db";
import { act, choice, pageOf, turner, type Module, type Pages } from "../ask";
import { at, COLOR, embed, link, row, type Card } from "../cards";
import { comicSelect, lookCard } from "../comics";
import { clip, count, plain, stack } from "../text";

const like = (q: string) => ({ contains: q.slice(0, 60), mode: "insensitive" as const });
/** An answer can be shown to a whole channel, so it never holds what a reader has to be asked about first. */
const SHELF = onShelf(false);
const SIZE = 6;

/** The newest first, as on the rack itself. */
async function newCard(page: number): Promise<Card> {
  const all = await db.comicRun.findMany({ where: SHELF, orderBy: [{ newestAt: { sort: "desc", nulls: "last" } }, { id: "desc" }], take: 60, select: { id: true } });
  if (all.length === 0) return { embeds: [embed("The comic rack is empty", COLOR.quiet).setDescription("Somebody has to be the first. Any thread you wrote in can become an issue.")], components: [row(link("/comics/runs/new", "Start a comic"))] };
  const { at: now, pages, items } = pageOf(all, page, SIZE);
  const runs = await db.comicRun.findMany({ where: { id: { in: items.map((r) => r.id) } }, select: comicSelect });
  const lines = items.flatMap(({ id }) => {
    const r = runs.find((x) => x.id === id);
    if (!r) return [];
    const latest = r.issues[0];
    return [`**[${plain(r.title)}](${at(`/comics/runs/${r.id}`)})**, ${RUN_TYPES[r.type].name.toLowerCase()} by ${plain(r.owner.username)}\n${latest ? `#${latest.issueNumber}${latest.title ? `, ${plain(latest.title)}` : ""}` : "No issues yet"}${r.newestAt ? `, <t:${Math.floor(r.newestAt.getTime() / 1000)}:R>` : ""}`];
  });
  return { embeds: [embed("On the comic rack", COLOR.red).setURL(at("/rack")).setDescription(stack(lines))], components: [...turner("comics", now, pages), row(link("/rack", "Open the comic rack"), link("/comics/runs/new", "Start a comic"))] };
}
export const comicPages: Pages = { comics: (_, page) => newCard(page) };

async function findComic(text: string) {
  const byId = /^[0-9a-f-]{36}$/i.test(text) ? { id: text } : { title: like(text) };
  const found = await db.comicRun.findFirst({ where: { AND: [SHELF, byId] }, orderBy: { newestAt: { sort: "desc", nulls: "last" } }, select: { ...comicSelect, _count: { select: { subscriptions: true } } } });
  if (!found) throw new ApiError(404, `There is no comic called “${clip(plain(text), 60)}” on the rack. Pick one from the list as you type.`);
  return found;
}

export const comics: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("comics")
        .setDescription("The comic rack: stories from the forum, printed as comics")
        .addSubcommand((s) => s.setName("new").setDescription("What just came in"))
        .addSubcommand((s) => s.setName("look").setDescription("One comic, with its cover and its issues").addStringOption((o) => o.setName("name").setDescription("Which one").setRequired(true).setAutocomplete(true)))
        .addSubcommand((s) => s.setName("mine").setDescription("Your own comics, what you follow, and where you stopped reading")),
      complete: async (i) => {
        const q = i.options.getFocused().trim();
        const found = await db.comicRun.findMany({ where: { ...SHELF, title: q ? like(q) : undefined }, orderBy: { newestAt: { sort: "desc", nulls: "last" } }, take: 25, select: { id: true, title: true, owner: { select: { username: true } } } });
        return found.map((r) => choice(`${clip(r.title, 70)}, ${r.owner.username}`, r.id));
      },
      actions: {
        new: act({ who: "anyone", run: () => newCard(1) }),
        look: act({
          who: "anyone",
          run: async (i) => {
            const c = await findComic(i.options.getString("name", true));
            return lookCard(c, c._count.subscriptions);
          },
        }),
        mine: act({
          who: "linked",
          run: async (_, viewer) => {
            const [box, reading] = await Promise.all([longBox(viewer), keepReading(viewer, 4)]);
            const made = box.runs.slice(0, 10).map((r) => `**[${plain(r.title)}](${at(`/comics/runs/${r.id}`)})**, ${RUN_STATUS[r.status].name.toLowerCase()}, ${count(r.issues, "issue")}${r.waiting > 0 ? `\n✉️ ${count(r.waiting, "letter waits", "letters wait")} for you` : ""}`);
            const unread = box.pulls.flatMap((p) => p.newest.filter((x) => !x.read).slice(0, 1).map((x) => `**[${plain(p.title)} #${x.issueNumber}](${at(`/comics/runs/${p.id}/read?issue=${x.issueNumber}`)})**`)).slice(0, 8);
            const e = embed("Your Long Box", COLOR.red).setURL(at("/me/shelf")).setDescription(made.length ? stack(made, 3000) : "You have not made a comic yet. Any thread you wrote in can become an issue.");
            if (unread.length) e.addFields({ name: "New on your pull list", value: clip(unread.join("\n"), 1024) });
            if (reading.length) e.addFields({ name: "Where you stopped", value: clip(reading.map((r) => `**[${plain(r.title)}](${at(r.href)})**, ${r.read} of ${r.of} read`).join("\n"), 1024) });
            return { embeds: [e], components: [row(link("/me/shelf", "Open your Long Box"), link("/comics/runs/new", "Start a comic"))] };
          },
        }),
      },
    },
  ],
  presses: {
    "comic:pull": {
      who: "member",
      tell: async (_, [id], viewer) => {
        const run = await db.comicRun.findFirst({ where: { id, deletedAt: null, status: { in: [...LIVE] } }, select: { title: true } });
        if (!run) throw new ApiError(404, "That comic is no longer on the rack.");
        const { pulling } = await togglePull(viewer, id);
        return pulling ? `**${plain(run.title)}** is on your pull list. I will tell you when the next issue is out.` : `**${plain(run.title)}** is off your pull list. Press the button again if that was not what you meant.`;
      },
    },
  },
};
