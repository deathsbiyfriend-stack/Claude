import { ButtonStyle, SlashCommandBuilder, StringSelectMenuBuilder, type StringSelectMenuInteraction } from "discord.js";
import { ApiError } from "../../api";
import { ATTRIBUTE_LIST, ATTRIBUTES, type AttributeKey } from "../../attributes";
import { isStrength, priceFor } from "../../boosters/perks";
import { forStrength, fromBoost, splitOf, type Split } from "../../boosters/purse";
import { itemName, piecesLent } from "../../cards/catalog";
import { equipCosmetic } from "../../characters";
import { db } from "../../db";
import { buyItem, getRanks, onSaleTo, REWARDS } from "../../economy";
import { priceAtRank, risesWithRank } from "../../pricing";
import type { Viewer } from "../../roles";
import { getRank, trainingProblem } from "../../stats";
import { act, characterChoices, choice, findCharacter, pageOf, turner, type Module, type Pages } from "../ask";
import { at, button, calledBy, COLOR, embed, link, row, type Card } from "../cards";
import { WRITING_PAY } from "../../writing-coins";
import { attributeNamed, clip, count, plain, stack } from "../text";

const SHELF = 12;
const coins = (n: number) => count(n, "coin");
const parts = ({ earned, boost }: Split, mark = "**") => `${mark}${earned.toLocaleString("en")}${mark} earned and ${mark}${boost.toLocaleString("en")}${mark} from boosting`;
/** A balance in one line, with both kinds of coins for somebody who has both. */
const balance = async (viewer: Viewer) => {
  const split = await splitOf(viewer);
  return `You have ${coins(viewer.coins)}${split ? `: ${parts(split, "")}` : ""}`;
};

/** What the shelf says. Some prices depend on the rank of whoever it is for. */
const price = (i: { type: string; cost: number; cosmeticType: string | null }, viewer: Viewer | null) => `${risesWithRank(i.type) ? "from " : ""}${coins(priceFor(i, viewer?.boosterTier ?? 0))}`;

async function shopPage(page: number, viewer: Viewer | null): Promise<Card> {
  // Decorations, fonts, phones and cover finishes only make sense when you can see them, so those stay on the website.
  const stock = await db.shopItem.findMany({ where: { available: true, ...onSaleTo(viewer), OR: [{ cosmeticType: null }, { cosmeticType: { notIn: ["CARD", "FONT", "PHONE", "COMIC"] } }] }, orderBy: [{ type: "asc" }, { cosmeticType: "asc" }, { cost: "asc" }], select: { id: true, name: true, description: true, cost: true, type: true, cosmeticType: true } });
  if (stock.length === 0) return { embeds: [embed("The shop is empty").setDescription("Even the 25th century has supply problems.")] };
  const { at: now, pages, items } = pageOf(stock, page, SHELF);
  const e = embed("The shop")
    .setURL(at("/shop"))
    .setDescription(stack(items.map((i) => `**${plain(i.name)}**, ${price(i, viewer)}\n${clip(plain(i.description), 200)}`)));
  if (viewer) e.setFooter({ text: await balance(viewer) });
  const menu = new StringSelectMenuBuilder().setCustomId("shop:look").setPlaceholder("Buy something").addOptions(items.map((i) => ({ label: clip(i.name, 100), description: price(i, viewer), value: i.id })));
  return { embeds: [e], components: [row(menu), ...turner("shop", now, pages), row(link("/shop#cards", "See decorations, fonts, phones and covers"))] };
}

/** Asks before any coins are spent. Everything needed to finish is in the button. */
async function confirm(viewer: Viewer, itemId: string, characterText: string | null, attribute: AttributeKey | null): Promise<Card | string> {
  const item = await db.shopItem.findFirst({ where: { id: itemId, available: true, ...onSaleTo(viewer) } });
  if (!item) throw new ApiError(404, "That is not for sale. Pick an item from the list as you type.");
  if (item.type === "RESISTANCE" || item.type === "RANK_UP") return { content: "", embeds: [embed(plain(item.name)).setDescription(`${plain(item.description)}\n\nThe price follows the character’s rank, and starts at **${coins(item.cost)}**. Choose who it is for on the website.`)], components: [row(link(item.type === "RANK_UP" ? "/shop#rank-up" : "/shop#power", "Choose on the website"))] };
  let target = "";
  let who = "-";
  let cost = priceFor(item, viewer.boosterTier);
  if (item.type === "ATTRIBUTE_UP") {
    if (!attribute) return `**${plain(item.name)}** raises one attribute. Run \`/shop\` again with the item, the character and the attribute filled in, and I will take it from there.`;
    const character = await findCharacter(viewer, characterText, "played");
    who = character.id;
    const [{ total }, ranks] = await Promise.all([db.characterStats.findUniqueOrThrow({ where: { characterId: character.id }, select: { total: true } }), getRanks()]);
    const problem = trainingProblem(plain(calledBy(character)), total, item.value, ranks);
    if (problem) return { content: "", embeds: [embed(plain(item.name)).setDescription(`${problem}.`)], components: [row(link("/shop#rank-up", "Rank up on the website"))] };
    cost = priceAtRank(item.cost, getRank(total, ranks).order);
    target = `\n\nThis adds **${item.value}** to **${plain(calledBy(character))}’s ${ATTRIBUTES[attribute].label}**.`;
  }
  const purse = isStrength(item.type) ? await forStrength(viewer) : viewer.coins;
  const left = purse - cost;
  const boosted = purse < viewer.coins ? fromBoost(viewer) : 0;
  const e = embed(`Buy ${plain(item.name)}?`).setDescription(`${plain(item.description)}${target}\n\nIt costs **${coins(cost)}**. ${left >= 0 ? (boosted > 0 ? `You would have ${left.toLocaleString("en")} left of the ${purse.toLocaleString("en")} you earned. Your ${boosted.toLocaleString("en")} from boosting cannot be used for this.` : `You would have ${(viewer.coins - cost).toLocaleString("en")} left.`) : `You have ${viewer.coins.toLocaleString("en")}${boosted > 0 ? `, but ${boosted.toLocaleString("en")} of them came with your boost and cannot make a character stronger` : ""}, so you are ${coins(-left)} short.`}`);
  return { content: "", embeds: [e], components: [row(button(`shop:buy:${item.id}:${who}:${attribute ?? "-"}`, "Confirm", ButtonStyle.Success, left < 0), button("shop:no", "Cancel"))] };
}

export const economyPages: Pages = { shop: (_, page, viewer) => shopPage(page, viewer) };

const wearable = (userId: string, q: string) =>
  db.inventory.findMany({ where: { userId, item: { cosmeticType: { in: ["OUTFIT", "EMBLEM", "WEAPON"] }, name: { contains: q, mode: "insensitive" } } }, include: { item: true }, orderBy: { item: { name: "asc" } }, take: 25 });
const SLOT: Record<string, string> = { OUTFIT: "outfit", EMBLEM: "emblem", WEAPON: "weapon", BANNER: "banner", SCENE: "animated scene", CARD: "card decoration", FONT: "font", PHONE: "phone", COMIC: "finish for comic covers" };

export const economy: Module = {
  commands: [
    {
      data: new SlashCommandBuilder().setName("coins").setDescription("Your balance, and where it came from"),
      actions: {
        "": act({
          who: "linked",
          run: async (_, viewer) => {
            const latest = await db.coinTransaction.findMany({ where: { userId: viewer.id }, orderBy: { createdAt: "desc" }, take: 6 });
            const split = await splitOf(viewer);
            const both = split ? `${parts(split)}. The ones from boosting buy everything except ranks, training, resistances and healing.\n\n` : "";
            const owes = viewer.coins < 0 ? `You owe **${coins(-viewer.coins)}**, from posts that are gone or shorter now. What you earn next pays that off first.\n\n` : "";
            const lines = latest.map((t) => `**${t.amount < 0 ? "−" : "+"}${Math.abs(t.amount)}** ${plain(clip(t.reason, 120))}, <t:${Math.floor(t.createdAt.getTime() / 1000)}:R>`).join("\n") || `No transactions yet. An approved character is worth ${REWARDS.characterApproved}, and an approved post ${WRITING_PAY.post} plus ${WRITING_PAY.coins} for every ${WRITING_PAY.every} characters.`;
            return { embeds: [embed(viewer.coins < 0 ? "In the red" : coins(viewer.coins)).setDescription(`${owes}${both}${lines}`)], components: [row(link(`/u/${encodeURIComponent(viewer.username)}#spending`, "What you bought, and refunds"))] };
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName("shop")
        .setDescription("Look around the shop, or buy something")
        .addStringOption((o) => o.setName("item").setDescription("Go straight to one item").setAutocomplete(true))
        .addStringOption((o) => o.setName("character").setDescription("For training: who gets it").setAutocomplete(true))
        .addStringOption((o) => o.setName("attribute").setDescription("For training: which attribute").addChoices(ATTRIBUTE_LIST.map((a) => ({ name: a.label, value: a.key })))),
      complete: async (i, viewer) => {
        const now = i.options.getFocused(true);
        if (now.name === "character") return viewer ? characterChoices(viewer, now.value, "played") : [];
        return (await db.shopItem.findMany({ where: { available: true, ...onSaleTo(viewer), name: { contains: now.value, mode: "insensitive" } }, orderBy: { cost: "asc" }, take: 25 })).map((s) => choice(`${s.name}, ${price(s, viewer)}`, s.id));
      },
      actions: {
        "": act({
          who: "linked",
          run: async (i, viewer) => {
            const typed = i.options.getString("item");
            if (!typed) return shopPage(1, viewer);
            const item = await db.shopItem.findFirst({ where: { available: true, ...onSaleTo(viewer), OR: [{ name: { equals: typed, mode: "insensitive" } }, ...(/^[0-9a-f-]{36}$/i.test(typed) ? [{ id: typed }] : [])] }, select: { id: true } });
            if (!item) throw new ApiError(404, `We do not stock “${clip(typed, 60)}”. Pick an item from the list as you type.`);
            return confirm(viewer, item.id, i.options.getString("character"), attributeNamed(i.options.getString("attribute") ?? ""));
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("inventory").setDescription("What you own, and who is wearing it"),
      actions: {
        "": act({
          who: "linked",
          run: async (_, viewer) => {
            const [held, worn] = await Promise.all([db.inventory.findMany({ where: { userId: viewer.id, quantity: { gt: 0 } }, include: { item: true }, orderBy: [{ item: { type: "asc" } }, { item: { name: "asc" } }] }), db.characterCosmetic.findMany({ where: { character: { userId: viewer.id, droppedAt: null } }, select: { itemId: true, character: { select: { name: true, alias: true } } } })]);
            const lent = piecesLent(viewer.boosterTier).map((p) => `**${plain(itemName(p))}** (card decoration), lent to you while you boost`);
            if (held.length + lent.length === 0) return "You own nothing yet. Minimalism suits you. `/shop` has the alternative.";
            const lines = held.map((h) => {
              const on = worn.filter((w) => w.itemId === h.itemId).map((w) => plain(calledBy(w.character)));
              const about = h.item.cosmeticType ? SLOT[h.item.cosmeticType] : h.quantity > 1 ? `× ${h.quantity}` : "";
              return `**${plain(h.item.name)}**${about ? ` ${h.item.cosmeticType ? `(${about})` : about}` : ""}${on.length ? `, worn by ${on.join(" and ")}` : h.equipped ? ", on your profile" : ""}`;
            });
            return { embeds: [embed("Your inventory").setDescription(stack([...lines, ...lent])).setFooter({ text: await balance(viewer) })], components: [row(link("/shop", "Open the shop"))] };
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder()
        .setName("equip")
        .setDescription("Put on something you own, or take it off")
        .addStringOption((o) => o.setName("item").setDescription("An outfit, emblem or weapon you own").setRequired(true).setAutocomplete(true))
        .addStringOption((o) => o.setName("character").setDescription("Who wears it. Leave empty for your main").setAutocomplete(true)),
      complete: async (i, viewer) => {
        if (!viewer) return [];
        const now = i.options.getFocused(true);
        if (now.name === "character") return characterChoices(viewer, now.value, "mine");
        return (await wearable(viewer.id, now.value)).map((h) => choice(`${h.item.name} (${SLOT[h.item.cosmeticType!]})`, h.itemId));
      },
      actions: {
        "": act({
          who: "member",
          run: async (i, viewer) => {
            const typed = i.options.getString("item", true);
            const mine = await wearable(viewer.id, "");
            const held = mine.find((h) => h.itemId === typed) ?? mine.find((h) => h.item.name.toLowerCase() === typed.toLowerCase());
            if (!held) throw new ApiError(404, "You do not own anything wearable by that name. Pick one from the list as you type.");
            const character = await findCharacter(viewer, i.options.getString("character"), "mine");
            const on = await db.characterCosmetic.findFirst({ where: { characterId: character.id, itemId: held.itemId } });
            await equipCosmetic(viewer, character.id, held.itemId, !on);
            return on ? `**${plain(calledBy(character))}** took off **${plain(held.item.name)}**.` : `**${plain(calledBy(character))}** is now wearing **${plain(held.item.name)}**. A strong choice for any century.`;
          },
        }),
      },
    },
  ],
  presses: {
    "shop:look": { who: "linked", run: (i, _, viewer) => confirm(viewer, (i as StringSelectMenuInteraction).values[0], null, null) },
    "shop:no": { who: "anyone", run: async () => ({ content: "Cancelled. Your coins are untouched.", embeds: [], components: [] }) },
    "shop:buy": {
      who: "linked",
      once: true,
      run: async (_, [itemId, who, attribute], viewer) => {
        const { coins: left, split, item, upgraded } = await buyItem(viewer.id, { itemId, characterId: who === "-" ? null : who, attribute: attribute === "-" ? null : (attribute as AttributeKey) });
        const what = upgraded
          ? `**${plain(upgraded.name)}’s ${ATTRIBUTES[upgraded.attribute].label}** went from ${upgraded.from} to **${upgraded.to}**.${upgraded.rankAfter !== upgraded.rankBefore ? ` They are now **${plain(upgraded.rankAfter)}**.${upgraded.unlocked.length ? `\nUnlocked: ${upgraded.unlocked.join(", ")}.` : ""}` : ""}`
          : `**${plain(item.name)}** is yours.${item.card ? " Put it on from the character’s page: choose **Design their card**." : item.type === "COSMETIC" ? " Put it on with `/equip`, or on the website." : ""}`;
        return { content: "", embeds: [embed("Purchase complete", COLOR.green).setDescription(`${what}\n\nYou have ${coins(left)} left${split ? `: ${parts(split)}` : ""}.`)], components: item.card ? [row(link("/roster", "Open the roster"))] : [] };
      },
    },
  },
};
