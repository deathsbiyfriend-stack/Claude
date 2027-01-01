import { scaleName, SCALES, stepOf } from "../../scale/rules";
import { SlashCommandBuilder } from "discord.js";
import { ApiError } from "../../api";
import { getCharacter, RANKED } from "../../characters";
import { freeToClaim } from "../../claims";
import { db } from "../../db";
import { ON_SHOW } from "../../npcs/filters";
import type { Viewer } from "../../roles";
import type { Sheet } from "../../sheet-diff";
import { act, characterChoices, findCharacter, pageOf, turner, type Module, type Pages } from "../ask";
import { at, calledBy, COLOR, embed, link, row, sheetCard, withPicture } from "../cards";
import { clip, count, plain, stack } from "../text";

const share = "Let everyone in the channel see the answer";
const claimed = { claimedAs: { not: null }, kind: "CANON" as const };

/** The name behind the mask, from the sheet a moderator read. An edit made since may still be unread. */
const real = (c: { claimedAs: string | null; reviewedSheet: unknown }) => {
  const name = (c.reviewedSheet as Sheet | null)?.name;
  return name && name.toLowerCase() !== c.claimedAs?.toLowerCase() ? `, ${plain(name)}` : "";
};

async function claimList(q: string, page: number) {
  const all = await db.character.findMany({
    where: { ...claimed, ...(q && { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { claimedAs: { contains: q, mode: "insensitive" as const } }] }) },
    orderBy: { claimedAs: "asc" },
    select: { id: true, claimedAs: true, reviewedSheet: true, portraitUrl: true, user: { select: { username: true } } },
  });
  if (q && all.length === 0)
    return { embeds: [embed(`Nobody holds ${plain(clip(q, 60))}`, COLOR.green).setDescription("At least, nobody who goes by that name in my databanks. Check the roster if you are unsure of the spelling.")], components: [row(link("/characters/new", "Try out for them"), link("/roster", "Roster"))] };
  if (all.length === 0) return { embeds: [embed("Nobody has claimed anyone", COLOR.green).setDescription("Every hero and villain is free. An unusual timeline.")], components: [row(link("/characters/new", "Make a character"))] };
  const { at: now, pages, items } = pageOf(all, page, 15);
  const e = embed(q ? `Claims matching “${plain(clip(q, 60))}”` : `${count(all.length, "character")} claimed`).setDescription(stack(items.map((c) => `**[${plain(c.claimedAs!)}](${at(`/characters/${c.id}`)})**${real(c)}. Played by ${plain(c.user.username)}`)));
  return { embeds: [all.length === 1 ? withPicture(e, all[0].portraitUrl) : e], components: turner("claims", now, pages, [q.replace(/:/g, "").slice(0, 40)]) };
}

async function ranking(page: number, viewer: Viewer | null, step: number | null = null) {
  const size = step === null ? null : SCALES[step];
  const everybody = await db.character.findMany({ where: RANKED, orderBy: [{ stats: { might: "desc" } }, { name: "asc" }], select: { id: true, name: true, alias: true, userId: true, stats: { select: { total: true, rank: true, scale: true, might: true } }, user: { select: { username: true } } } });
  const all = step === null ? everybody : everybody.filter((c) => stepOf(c.stats!.scale) === step);
  if (all.length === 0 && size) return { embeds: [embed(`Nobody stands at ${size.label} yet`).setDescription("There is room at the top of that list, then.")] };
  if (all.length === 0) return { embeds: [embed("Nobody is ranked yet").setDescription("The leaderboard fills up as characters are approved.")] };
  const { at: now, pages, items } = pageOf(all, page, 10);
  // Characters with the same might share a place, as they do on the website.
  const place = (might: number) => all.findIndex((c) => c.stats!.might === might) + 1;
  const mine = viewer ? all.filter((c) => c.userId === viewer.id) : [];
  return {
    embeds: [
      embed(size ? `Ranking: ${size.label}` : "Ranking")
        .setURL(at(size ? `/roster?scale=${size.key.toLowerCase()}` : "/roster"))
        .setDescription(stack(items.map((c) => `${c.userId === viewer?.id ? "➤ " : ""}**${place(c.stats!.might)}.** [${plain(calledBy(c))}](${at(`/characters/${c.id}`)}), **${c.stats!.might}** might, ${scaleName(c.stats!.scale)}, ${c.stats!.total} points. ${plain(c.user.username)}`)))
        .setFooter({ text: mine.length ? `Yours: ${mine.slice(0, 5).map((c) => `${calledBy(c)} #${place(c.stats!.might)}`).join(", ")}` : count(all.length, "character") }),
    ],
    components: turner("ranking", now, pages, step === null ? [] : [String(step)]),
  };
}

export const characterPages: Pages = {
  claims: ([q = ""], page) => claimList(q, page),
  ranking: ([step], page, viewer) => ranking(page, viewer, step ? Math.min(SCALES.length - 1, Number(step)) : null),
};

export const characters: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("sheet")
        .setDescription("A character’s attributes, rank, abilities and record")
        .addStringOption((o) => o.setName("character").setDescription("Leave empty for your own").setAutocomplete(true))
        .addBooleanOption((o) => o.setName("share").setDescription(share)),
      complete: (i, viewer) => characterChoices(viewer, i.options.getFocused(), "all"),
      actions: {
        "": act({
          who: "anyone",
          run: async (i, viewer) => {
            const typed = i.options.getString("character");
            if (!typed && !viewer) throw new ApiError(401, "Tell me whose sheet you want, or run `/link` so I know which characters are yours.");
            const { id, name } = await findCharacter(viewer, typed, "all");
            // Shared in a channel, only what the public roster shows.
            const sheet = await getCharacter(id, i.options.getBoolean("share") ? null : viewer);
            if (!sheet) throw new ApiError(403, `${plain(name)} has not been approved yet, so I can only show that sheet to you. Leave out “share”.`);
            return { embeds: [sheetCard(sheet)], components: [row(link(`/characters/${id}`, "Open the full sheet"))] };
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("characters").setDescription("Everyone a player plays").addStringOption((o) => o.setName("player").setDescription("Their name on the forum. Leave empty for yourself").setAutocomplete(true)).addBooleanOption((o) => o.setName("share").setDescription(share)),
      complete: async (i) => (await db.user.findMany({ where: { username: { contains: i.options.getFocused(), mode: "insensitive" } }, orderBy: { username: "asc" }, take: 25, select: { username: true } })).map((u) => ({ name: u.username, value: u.username })),
      actions: {
        "": act({
          who: "anyone",
          run: async (i, viewer) => {
            const typed = i.options.getString("player");
            if (!typed && !viewer) throw new ApiError(401, "Tell me whose characters you want, or run `/link` so I know who you are.");
            const user = await db.user.findFirst({ where: typed ? { username: { equals: typed, mode: "insensitive" } } : { id: viewer!.id }, select: { id: true, username: true } });
            if (!user) throw new ApiError(404, `Nobody on the forum is called “${clip(typed!, 40)}”.`);
            const mine = user.id === viewer?.id && !i.options.getBoolean("share");
            const all = await db.character.findMany({ where: { userId: user.id, droppedAt: null, isSystemNpc: false, ...(!mine && ON_SHOW) }, orderBy: [{ isNpc: "asc" }, { approved: "desc" }, { stats: { total: "desc" } }], take: 40, include: { stats: true } });
            const state = (c: (typeof all)[number]) => (c.approved ? `${c.stats!.total} points, ${c.stats!.rank}, ${scaleName(c.stats!.scale)}` : c.moderationStatus === "PENDING" ? "waiting for a moderator" : "needs changes");
            const line = (c: (typeof all)[number]) => `**[${plain(calledBy(c))}](${at(`/characters/${c.id}`)})**, ${state(c)}`;
            const cast = all.filter((c) => c.isNpc);
            return { embeds: [embed(`${plain(user.username)}’s characters`).setURL(at(`/u/${user.username}`)).setDescription(stack([...all.filter((c) => !c.isNpc).map(line), ...(cast.length > 0 ? [`\n**Their NPCs**`, ...cast.map(line)] : [])]) || "Nobody yet. History is patient.")] };
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("claims").setDescription("See who is taken, or check one character").addStringOption((o) => o.setName("character").setDescription("A name, such as Batman").setMaxLength(60)).addBooleanOption((o) => o.setName("share").setDescription(share)),
      actions: { "": act({ who: "anyone", run: (i) => claimList(i.options.getString("character")?.trim() ?? "", 1) }) },
    },
    {
      data: new SlashCommandBuilder().setName("free").setDescription("Characters who were given up and are open again").addBooleanOption((o) => o.setName("share").setDescription(share)),
      actions: {
        "": act({
          who: "anyone",
          run: async () => {
            const free = await freeToClaim(15);
            return { embeds: [embed("Free to claim", COLOR.green).setDescription(free.length ? free.map((f) => `**${plain(f.name)}**, since <t:${Math.floor(f.publishedAt.getTime() / 1000)}:R>`).join("\n") : "Nobody has been given up lately. Anyone missing from `/claims` is free too.")], components: [row(link("/characters/new", "Try out for someone"))] };
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("ranking").setDescription("The mightiest characters on the forum").addStringOption((o) => o.setName("scale").setDescription("Only one step of the ladder").addChoices(...SCALES.map((s, n) => ({ name: s.label, value: String(n) })))).addBooleanOption((o) => o.setName("share").setDescription(share)),
      actions: { "": act({ who: "anyone", run: (i, viewer) => ranking(1, viewer, i.options.getString("scale") === null ? null : Number(i.options.getString("scale"))) }) },
    },
  ],
};
