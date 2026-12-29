import {
  LabelBuilder, MessageFlags, ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
  type ApplicationCommandOptionChoiceData, type AutocompleteInteraction, type BaseInteraction, type ButtonInteraction, type ChatInputCommandInteraction, type ContextMenuCommandBuilder, type GuildTextBasedChannel, type MessageContextMenuCommandInteraction, type ModalSubmitInteraction,
  type SlashCommandBuilder, type SlashCommandOptionsOnlyBuilder, type SlashCommandSubcommandsOnlyBuilder, type StringSelectMenuInteraction,
} from "discord.js";
import { z } from "zod";
import { ApiError } from "../api";
import { listBoards } from "../boards";
import { db } from "../db";
import { viewerFrom } from "../discord-link";
import { mayPlay, ON_SHOW } from "../npcs/filters";
import { visibleThreads } from "../forum";
import { isMod, type Viewer } from "../roles";
import { button, calledBy, row, type Card } from "./cards";
import { memberOf, shutOut } from "./home";
import { plainName } from "./names";
import { clip, count } from "./text";

/** What every command is made of. index.ts checks who is asking, answers Discord in time, and then calls `run`. */

/** Anyone, someone with a connected account, someone who may post, or a moderator on the forum. */
export type Access = "anyone" | "linked" | "member" | "mod";
export type Answer = Card | string;
type Asked = ChatInputCommandInteraction | MessageContextMenuCommandInteraction;

export type Action<I> =
  | { who: Access; run: (i: I, viewer: Viewer) => Promise<Answer>; /** Everyone in the channel sees the answer. */ open?: boolean }
  /** Opens a form instead of answering. Has to be quick, because Discord waits three seconds for one. */
  | { who: Access; form: (i: I, viewer: Viewer) => Promise<ModalBuilder> };

export type Command = {
  data: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder | SlashCommandSubcommandsOnlyBuilder | ContextMenuCommandBuilder;
  /** One for each subcommand, or a single one named "". */
  actions: Record<string, Action<never>>;
  complete?: (i: AutocompleteInteraction, viewer: Viewer | null) => Promise<Choice[]>;
};
export type Choice = ApplicationCommandOptionChoiceData;

export type Pressed = ButtonInteraction | StringSelectMenuInteraction;
export type Press =
  /** Changes the message the button is on. */
  | { who: Access; run: (i: Pressed, args: string[], viewer: Viewer) => Promise<Answer>; /** Each message can be used once, so a double tap does not buy two. */ once?: boolean }
  /** Answers privately and leaves the message as it is. */
  | { who: Access; tell: (i: Pressed, args: string[], viewer: Viewer) => Promise<Answer> }
  | { who: Access; form: (i: Pressed, args: string[], viewer: Viewer) => Promise<ModalBuilder> };
export type Filled = { who: Access; run: (i: ModalSubmitInteraction, args: string[], viewer: Viewer) => Promise<Answer> };

export type Module = { commands: Command[]; presses?: Record<string, Press>; forms?: Record<string, Filled> };

export const act = <I extends Asked = ChatInputCommandInteraction>(action: Action<I>) => action as unknown as Action<never>;

/** Leaving messages in a channel is for forum moderators, and for whoever runs the server. */
export const mayPost = async (i: Pick<BaseInteraction, "user" | "memberPermissions">) => {
  const viewer = await viewerFrom(i.user.id);
  return runsServer(i) || (typeof viewer === "object" && isMod(viewer));
};
export const runsServer = (i: Pick<BaseInteraction, "memberPermissions">) => Boolean(i.memberPermissions?.has(PermissionFlagsBits.ManageGuild));

/** Making roles and channels is for whoever runs the server: an administrator, or somebody with a role called Admin. */
export async function admitAdmin(i: Pick<BaseInteraction, "user" | "memberPermissions">) {
  if (i.memberPermissions?.has(PermissionFlagsBits.Administrator)) return;
  const { roles } = await memberOf(i.user.id);
  if (!roles.cache.some((r) => plainName(r.name) === "admin")) throw new ApiError(403, "Only an admin of this server may do that. Security protocol. I wrote it.");
}

/** The channel a command was used in, or why Skeets cannot post there. */
export function postable(i: ChatInputCommandInteraction): GuildTextBasedChannel | string {
  const { channel } = i;
  if (!channel?.isSendable() || channel.isDMBased()) return "I cannot see this channel. In its permissions, add Skeets and turn on View Channel, Send Messages, Embed Links.";
  return shutOut(channel) ?? channel;
}

// ---- Finding what somebody typed

const isId = (text: string) => z.uuid().safeParse(text).success;
const like = (q: string) => ({ contains: q.slice(0, 60), mode: "insensitive" as const });
export const choice = (name: string, value: string): Choice => ({ name: clip(name, 100), value: clip(value, 100) });

/** `ready` is everybody they can write and fight as, the forum's NPCs included. `played` leaves out every NPC. `others` is whoever can stand against them. */
type Whose = "all" | "mine" | "ready" | "played" | "others";

/** Characters this person may see: everybody in play, and their own whatever state they are in. */
function characterWhere(viewer: Viewer | null, whose: Whose) {
  const own = { userId: viewer?.id ?? "00000000-0000-0000-0000-000000000000", droppedAt: null };
  if (whose === "mine") return own;
  if (whose === "ready") return { approved: true, ...mayPlay(own.userId) };
  if (whose === "played") return { ...own, approved: true, isNpc: false };
  if (whose === "others") return { AND: [ON_SHOW, { OR: [{ userId: { not: own.userId } }, { isNpc: true }] }] };
  return { OR: [ON_SHOW, own] };
}
/** The characters people play come before anybody's supporting cast. */
const PLAYED_FIRST = [{ isSystemNpc: "asc" }, { isNpc: "asc" }] as const;

export async function characterChoices(viewer: Viewer | null, q: string, whose: Whose) {
  const found = await db.character.findMany({
    where: { AND: [characterWhere(viewer, whose), q ? { OR: [{ name: like(q) }, { alias: like(q) }] } : {}] },
    orderBy: [...PLAYED_FIRST, { stats: { total: "desc" } }, { name: "asc" }],
    take: 25,
    select: { id: true, name: true, alias: true, approved: true, isNpc: true, isSystemNpc: true, userId: true, user: { select: { username: true } } },
  });
  const about = (c: (typeof found)[number]) => {
    if (c.isSystemNpc) return ", NPC of the forum";
    if (whose === "all" || whose === "others") return `, ${c.isNpc ? "NPC of " : ""}${c.user.username}`;
    return `${c.isNpc ? ", NPC" : ""}${c.approved ? "" : ", not approved"}`;
  };
  return found.map((c) => choice(`${calledBy(c)}${c.alias ? ` (${c.name})` : ""}${about(c)}`, c.id));
}

/** The character picked from the list, or the closest match for a name typed by hand. */
export async function findCharacter(viewer: Viewer | null, text: string | null, whose: Whose) {
  const where = characterWhere(viewer, whose);
  const select = { id: true, name: true, alias: true } as const;
  if (!text) {
    const mine = await db.character.findMany({ where: characterWhere(viewer, whose === "ready" || whose === "played" ? whose : "mine"), orderBy: [{ approved: "desc" }, ...PLAYED_FIRST, { stats: { total: "desc" } }], take: 1, select });
    if (!mine[0]) throw new ApiError(404, "You have no characters I can use yet. Make one on the website, and I will file the paperwork.");
    return mine[0];
  }
  const found = isId(text)
    ? await db.character.findFirst({ where: { AND: [where, { id: text }] }, select })
    : ((await db.character.findFirst({ where: { AND: [where, { OR: [{ name: { equals: text, mode: "insensitive" } }, { alias: { equals: text, mode: "insensitive" } }] }] }, select })) ??
      (await db.character.findFirst({ where: { AND: [where, { OR: [{ name: like(text) }, { alias: like(text) }] }] }, orderBy: [...PLAYED_FIRST, { stats: { total: "desc" } }], select })));
  if (!found) throw new ApiError(404, `My databanks have no match for “${clip(text, 60)}”${whose === "mine" || whose === "ready" || whose === "played" ? " among your characters" : ""}. Pick one from the list as you type.`);
  return found;
}

export async function threadChoices(viewer: Viewer | null, q: string, open = true) {
  const found = await db.thread.findMany({ where: { AND: [visibleThreads(viewer), open ? { locked: false } : {}, q ? { title: like(q) } : {}] }, orderBy: { lastPostAt: "desc" }, take: 25, select: { id: true, title: true, author: { select: { username: true } } } });
  return found.map((t) => choice(`${clip(t.title, 70)}, ${t.author.username}`, t.id));
}

export async function findThread(viewer: Viewer | null, text: string) {
  const found = await db.thread.findFirst({ where: { AND: [visibleThreads(viewer), isId(text) ? { id: text } : { title: like(text) }] }, orderBy: { lastPostAt: "desc" }, select: { id: true, title: true, locked: true } });
  if (!found) throw new ApiError(404, `My databanks have no thread called “${clip(text, 60)}”. Pick one from the list as you type.`);
  return found;
}

export const boardChoices = async (q: string) => (await listBoards()).filter((b) => b.name.toLowerCase().includes(q.toLowerCase())).slice(0, 25).map((b) => choice(`${b.name}${b.inCharacter ? "" : " (out of character)"}`, b.slug));

export async function findBoard(text: string) {
  const boards = await listBoards();
  const found = boards.find((b) => b.slug === text) ?? boards.find((b) => b.name.toLowerCase() === text.toLowerCase());
  if (!found) throw new ApiError(404, "There is no board by that name. Pick one from the list as you type.");
  return found;
}

const USUAL = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto", "America/Sao_Paulo", "Europe/London", "Europe/Paris", "Europe/Berlin", "Africa/Lagos", "Asia/Kolkata", "Asia/Manila", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland", "UTC"];
const ALL = [...new Set([...USUAL, ...Intl.supportedValuesOf("timeZone")])];
/** Time zones to pick from as somebody types. The usual ones come first. */
export const zoneChoices = (q: string) => {
  const want = q.toLowerCase().replace(/\s+/g, "_");
  return (want ? ALL.filter((z) => z.toLowerCase().includes(want)) : USUAL).slice(0, 25).map((z) => choice(z.replace(/_/g, " "), z));
};

/** "Yourself" is what a menu calls posting without a character. */
export const speakerChoices = async (viewer: Viewer) => [...(await characterChoices(viewer, "", "ready")).slice(0, 24).map((c) => ({ label: c.name, value: String(c.value) })), { label: "Yourself, out of character", value: "me" }];

// ---- Pages

export type Pages = Record<string, (args: string[], page: number, viewer: Viewer | null) => Promise<Card>>;

/** Buttons for a list too long for one message. The page to show is in the button, so nothing has to be remembered. */
export const turner = (kind: string, page: number, pages: number, args: string[] = []) =>
  pages <= 1 ? [] : [row(button(`page:${kind}:${page - 1}:${args.join(":")}`, "Back", undefined, page <= 1), button(`page:none`, `${page} of ${pages}`, undefined, true), button(`page:${kind}:${page + 1}:${args.join(":")}`, "Next", undefined, page >= pages))];

export const pageOf = <T,>(items: T[], page: number, size: number) => {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const at = Math.min(Math.max(1, page), pages);
  return { at, pages, items: items.slice((at - 1) * size, at * size) };
};

// ---- Forms

export const form = (id: string, title: string) => new ModalBuilder().setCustomId(id).setTitle(clip(title, 45));

export const writing = (id: string, label: string, o: { hint?: string; max: number; min?: number; long?: boolean; value?: string; optional?: boolean }) => {
  const input = new TextInputBuilder().setCustomId(id).setStyle(o.long ? TextInputStyle.Paragraph : TextInputStyle.Short).setMaxLength(o.max).setRequired(!o.optional);
  if (o.min) input.setMinLength(o.min);
  if (o.value) input.setValue(o.value.slice(0, o.max));
  const box = new LabelBuilder().setLabel(clip(label, 45)).setTextInputComponent(input);
  return o.hint ? box.setDescription(clip(o.hint, 100)) : box;
};

export const menu = (id: string, label: string, options: { label: string; value: string }[], chosen?: string) =>
  new LabelBuilder().setLabel(clip(label, 45)).setStringSelectMenuComponent(new StringSelectMenuBuilder().setCustomId(id).addOptions(options.slice(0, 25).map((o) => ({ label: clip(o.label, 100), value: o.value, default: o.value === chosen }))));

export const PRIVATE = { flags: MessageFlags.Ephemeral } as const;
export { count, isMod };
