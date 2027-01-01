import { ApplicationCommandType, ContextMenuCommandBuilder, SlashCommandBuilder, type MessageContextMenuCommandInteraction, type ModalSubmitInteraction } from "discord.js";
import { ApiError } from "../../api";
import { listBoards } from "../../boards";
import { db } from "../../db";
import { createPost, createThread, visibleThreads } from "../../forum";
import { takeToken } from "../../rate-limit";
import type { Viewer } from "../../roles";
import { postSchema, threadSchema } from "../../schemas";
import { yourTurns } from "../../threads/tracker";
import { count as many } from "../../threads/turns";
import { act, boardChoices, characterChoices, choice, findBoard, findCharacter, findThread, form, menu, speakerChoices, threadChoices, writing, type Module } from "../ask";
import { at, COLOR, embed, link, row } from "../cards";
import { bump } from "../relay";
import { clip, count, excerpt, plain, stack } from "../text";

/** What a Discord form can hold. The website takes longer posts. */
const FORM_LIMIT = 4000;
const LONGER = "Up to 4,000 characters. For longer posts, use the website.";

async function threadForm(viewer: Viewer, start: { board?: string; as?: string; content?: string }) {
  const boards = (await listBoards()).map((b) => ({ label: `${b.name}${b.inCharacter ? "" : " (out of character)"}`, value: b.slug }));
  const speakers = await speakerChoices(viewer);
  return form("post:thread", "Start a thread on the forum").addLabelComponents(
    writing("title", "Title", { min: 4, max: 120 }),
    menu("board", "Board", boards, start.board),
    menu("as", "Who is speaking", speakers, start.as ?? speakers[0].value),
    writing("content", "Your post", { long: true, max: FORM_LIMIT, value: start.content, hint: LONGER }),
  );
}

const chosen = (i: ModalSubmitInteraction, id: string) => i.fields.getStringSelectValues(id)[0];
const speaker = (value: string | undefined) => (!value || value === "me" ? null : value);

/** The same pace the website allows. */
function pace(viewer: Viewer) {
  if (!takeToken(`post:${viewer.id}`, 20, 5 * 60_000)) throw new ApiError(429, "You are posting very quickly. Take a breath and try again in a few minutes.");
}
const sent = (coins: number, href: string) => ({ content: `Filed in the official record. It earned you ${count(coins, "coin")}.`, components: [row(link(href, "Open it"))] });

export const writingCommands: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("forum")
        .setDescription("Read and write on the forum without leaving Discord")
        .addSubcommand((s) => s.setName("search").setDescription("Find a thread").addStringOption((o) => o.setName("for").setDescription("Words from the title or the posts").setRequired(true).setMinLength(2).setMaxLength(80)).addBooleanOption((o) => o.setName("share").setDescription("Let everyone in the channel see the answer")))
        .addSubcommand((s) => s.setName("turns").setDescription("The threads that wait for one of your characters"))
        .addSubcommand((s) => s.setName("reply").setDescription("Reply to a thread").addStringOption((o) => o.setName("thread").setDescription("Which one").setRequired(true).setAutocomplete(true)).addStringOption((o) => o.setName("as").setDescription("Who is speaking. Leave empty for your main").setAutocomplete(true)))
        .addSubcommand((s) => s.setName("post").setDescription("Start a thread").addStringOption((o) => o.setName("board").setDescription("Where it goes").setAutocomplete(true))),
      complete: async (i, viewer) => {
        const { name, value } = i.options.getFocused(true);
        if (name === "board") return boardChoices(value);
        if (name === "thread") return threadChoices(viewer, value);
        return viewer ? [...(await characterChoices(viewer, value, "ready")).slice(0, 24), choice("Yourself, out of character", "me")] : [];
      },
      actions: {
        search: act({
          who: "anyone",
          run: async (i, viewer) => {
            const q = i.options.getString("for", true).trim();
            const like = { contains: q, mode: "insensitive" as const };
            const eyes = i.options.getBoolean("share") ? null : viewer;
            const found = await db.thread.findMany({
              where: { AND: [visibleThreads(eyes), { OR: [{ title: like }, { posts: { some: { content: like, moderationStatus: "APPROVED" } } }] }] },
              orderBy: { lastPostAt: "desc" },
              take: 8,
              select: { id: true, title: true, category: true, lastPostAt: true, author: { select: { username: true } }, posts: { where: { content: like, moderationStatus: "APPROVED" }, orderBy: { createdAt: "asc" }, take: 1, select: { content: true } }, _count: { select: { posts: { where: { isOpening: false, moderationStatus: "APPROVED" } } } } },
            });
            if (found.length === 0) return `No thread in the timestream mentions “${clip(plain(q), 80)}”.`;
            const boards = await listBoards();
            const around = (content: string) => {
              const text = excerpt(content, 20_000);
              const hit = Math.max(0, text.toLowerCase().indexOf(q.toLowerCase()) - 50);
              return `${hit > 0 ? "…" : ""}${clip(text.slice(hit), 130)}`;
            };
            return {
              embeds: [
                embed(`Threads about “${clip(plain(q), 80)}”`, COLOR.blue).setDescription(
                  stack(found.map((t) => `**[${plain(t.title)}](${at(`/threads/${t.id}`)})**\n${boards.find((b) => b.slug === t.category)?.name ?? t.category}, by ${plain(t.author.username)}, ${count(t._count.posts, "reply", "replies")}, <t:${Math.floor(t.lastPostAt.getTime() / 1000)}:R>${t.posts[0] ? `\n> ${around(t.posts[0].content)}` : ""}`), 4000, "\n\n"),
                ),
              ],
            };
          },
        }),
        turns: act({
          who: "member",
          run: async (_i, viewer) => {
            const { scenes, total } = await yourTurns(viewer, 10);
            const all = row(link("/threads/tracker", "All your threads"));
            if (total === 0) return { content: "Nobody is waiting for you in any timeline. Enjoy it. It never lasts.", components: [all] };
            return {
              embeds: [
                embed(`Your turn in ${many(total, "thread")}`, COLOR.blue)
                  .setDescription(
                    stack(
                      scenes.map((s) => {
                        const me = s.cast.find((c) => c.characterId === s.characterId)?.name ?? "";
                        return `**[${plain(s.title)}](${at(`/threads/${s.threadId}#post-${s.firstNew}`)})**\n${plain(me)} has ${many(s.newPosts, "new post")} to answer. ${plain(s.last.name)} wrote <t:${Math.floor(new Date(s.last.at).getTime() / 1000)}:R>${s.fight ? ", and there is a fight on" : ""}.`;
                      }),
                      4000,
                      "\n\n",
                    ),
                  )
                  .setFooter(total > scenes.length ? { text: `and ${total - scenes.length} more on the website` } : null),
              ],
              components: [all],
            };
          },
        }),
        reply: act({
          who: "member",
          form: async (i, viewer) => {
            const thread = await findThread(viewer, i.options.getString("thread", true));
            const typed = i.options.getString("as");
            const speakers = await speakerChoices(viewer);
            const as = typed === "me" ? "me" : typed ? (await findCharacter(viewer, typed, "ready")).id : speakers[0].value;
            return form(`post:reply:${thread.id}`, `Reply: ${thread.title}`).addLabelComponents(menu("as", "Who is speaking", speakers, as), writing("content", "Your reply", { long: true, max: FORM_LIMIT, hint: LONGER }));
          },
        }),
        post: act({
          who: "member",
          form: async (i, viewer) => {
            const typed = i.options.getString("board");
            return threadForm(viewer, { board: typed ? (await findBoard(typed)).slug : undefined });
          },
        }),
      },
    },
    {
      data: new ContextMenuCommandBuilder().setName("Send to the forum").setType(ApplicationCommandType.Message),
      actions: {
        "": act<MessageContextMenuCommandInteraction>({
          who: "member",
          form: async (i, viewer) => {
            const message = i.targetMessage;
            if (message.author.id !== i.user.id) throw new ApiError(403, "I can only send your own words. Those belong to someone else.");
            if (!message.content.trim()) throw new ApiError(422, "There is no writing in that message for me to send.");
            return threadForm(viewer, { content: message.content });
          },
        }),
      },
    },
    {
      data: new SlashCommandBuilder().setName("bump").setDescription("Bring a quiet thread back to everyone’s attention").addStringOption((o) => o.setName("thread").setDescription("Which one").setRequired(true).setAutocomplete(true)),
      complete: (i, viewer) => threadChoices(viewer, i.options.getFocused()),
      actions: {
        "": act({
          who: "member",
          run: async (i, viewer) => {
            const thread = await findThread(null, i.options.getString("thread", true));
            return (await bump(thread.id, viewer)) ?? `I have put **${plain(thread.title)}** back in front of everyone.`;
          },
        }),
      },
    },
  ],
  forms: {
    "post:thread": {
      who: "member",
      run: async (i, _, viewer) => {
        const input = threadSchema.parse({ title: i.fields.getTextInputValue("title"), category: chosen(i, "board"), content: i.fields.getTextInputValue("content"), characterId: speaker(chosen(i, "as")) });
        pace(viewer);
        const { id, coins } = await createThread(viewer, input);
        return sent(coins, `/threads/${id}`);
      },
    },
    "post:reply": {
      who: "member",
      run: async (i, [threadId], viewer) => {
        const input = postSchema.parse({ threadId, content: i.fields.getTextInputValue("content"), characterId: speaker(chosen(i, "as")) });
        pace(viewer);
        const { id, coins } = await createPost(viewer, input);
        return sent(coins, `/threads/${threadId}#post-${id}`);
      },
    },
  },
};
