import { ButtonStyle, SlashCommandBuilder, StringSelectMenuBuilder, type StringSelectMenuInteraction } from "discord.js";
import { ApiError } from "../../api";
import { challenge, getOpenEncounter, resolve, respond, type OpenEncounter } from "../../combat";
import type { CombatLog } from "../../combat-engine";
import { defendRestores, whyNotAlone } from "../../combat-engine";
import { energyCost, isMove } from "../../stats";
import { db } from "../../db";
import { visibleThreads } from "../../forum";
import { bossTasks } from "../../nemesis/read";
import { skirmishTasks } from "../../skirmish/read";
import type { Viewer } from "../../roles";
import { namesOf, readSaved } from "../../skirmish/fights";
import { versus } from "../../skirmish/words";
import { act, characterChoices, choice, findCharacter, findThread, pageOf, threadChoices, turner, type Module, type Pages } from "../ask";
import { at, button, calledBy, COLOR, cornerField, embed, link, row, turnLine, type Card, type Row } from "../cards";
import { canWalkIn, skirmishSelect } from "../skirmishes";
import { clip, count, plain, stack } from "../text";
import { isUnderdog, leverageOf, whyNoPlan } from "../../scale/deeds";
import { sizeOf } from "../../scale/gap";
import { apart } from "../../scale/rules";

const OPEN = { in: ["ACTIVE" as const, "CHALLENGED" as const] };

const myFights = (userId: string) =>
  db.encounter.findMany({
    where: { kind: "DUEL", status: OPEN, combatants: { some: { OR: [{ playedById: userId }, { character: { userId } }] } } },
    orderBy: { updatedAt: "desc" },
    take: 25,
    select: { id: true, status: true, turnCharacterId: true, threadId: true, combatants: { select: { characterId: true, playedById: true, character: { select: { name: true, alias: true, userId: true } } } } },
  });

/** Team fights: the ones with room first, and then the ones going on. They are played in their threads. */
async function skirmishesCard(viewer: Viewer | null): Promise<Card> {
  const fights = await db.skirmish.findMany({ where: { outcome: null, encounter: { thread: visibleThreads(viewer) } }, orderBy: { createdAt: "desc" }, take: 20, select: skirmishSelect });
  const open = fights.filter((f) => !f.startedAt).sort((a, b) => Number(canWalkIn(b)) - Number(canWalkIn(a)));
  const live = fights.filter((f) => f.startedAt);
  const all = row(link("/skirmishes", "All skirmishes"), link("/skirmishes/new", "Open one"));
  if (fights.length === 0) return { embeds: [embed("No skirmishes right now", COLOR.quiet).setDescription("Two sides, up to four people on each. Somebody has to go first, and I am told I do not count.")], components: [all] };
  const title = (f: (typeof fights)[number]) => `**[${plain(versus(namesOf(f)))}](${at(`/threads/${f.encounter.threadId}#fight`)})**`;
  const there = (f: (typeof fights)[number], side: "A" | "B") => f.seats.filter((s) => s.side === side && s.status === "IN").length;
  const e = embed("Skirmishes", COLOR.red).setURL(at("/skirmishes"));
  if (open.length) e.addFields({ name: "Waiting for people", value: stack(open.map((f) => `${title(f)}, by ${plain(f.owner.username)}\n${there(f, "A")} of ${f.roomA} against ${there(f, "B")} of ${f.roomB}. ${f.join === "INVITE" ? "By invitation" : canWalkIn(f) ? "Anybody can join" : "Everybody is here"}.`), 1024) });
  if (live.length) e.addFields({ name: "Going on now", value: stack(live.map((f) => `${title(f)}\nRound ${readSaved(f.state)?.s.round ?? 1}, ${there(f, "A")} against ${there(f, "B")}${f.pausedAt ? ". Paused" : ""}`), 1024) });
  return { embeds: [e], components: [all] };
}

/** The fighters this player moves, and among them whoever is to move now. In a fight with an NPC that can be both sides. */
const sideOf = <T extends { characterId: string; playedById: string | null; character: { userId: string } }>(fight: { turnCharacterId: string | null; combatants: T[] }, userId: string) => {
  const mine = fight.combatants.filter((c) => (c.playedById ?? c.character.userId) === userId);
  return mine.find((c) => c.characterId === fight.turnCharacterId) ?? mine[0];
};

/** The fight as this player sees it: both sides, and buttons for whatever they may do now. */
async function panel(viewer: Viewer, encounterId: string, said = ""): Promise<Card> {
  const found = await db.encounter.findUnique({ where: { id: encounterId }, select: { threadId: true } });
  const fight = found && (await getOpenEncounter(found.threadId));
  if (!fight || fight.id !== encounterId) return { content: said || "That fight is over.", embeds: [], components: found ? [row(link(`/threads/${found.threadId}`, "Read the fight"))] : [] };
  const mine = fight.fighters.filter((f) => f.playerId === viewer.id);
  const me = mine.find((f) => f.characterId === fight.turnCharacterId) ?? mine[0];
  const them = fight.fighters.find((f) => f !== me)!;
  const open = link(`/threads/${found.threadId}#fight`, "Open the thread");
  const card = (title: string, text: string, components: Row[], color: number = COLOR.red) => ({
    content: said,
    embeds: [embed(title, color).setURL(at(`/threads/${found.threadId}#fight`)).setDescription(text).addFields(fight.fighters.map((f) => cornerField(f, f.characterId === fight.turnCharacterId ? "➤ " : "")))],
    components,
  });
  if (!me) return card(`${plain(fight.fighters[0].name)} against ${plain(fight.fighters[1].name)}`, "You are watching this one.", [row(open)]);

  const title = `${plain(me.name)} against ${plain(them.name)}`;
  if (fight.status === "CHALLENGED")
    return me.challenger
      ? card(title, `Waiting for **${plain(them.player)}** to accept.`, [row(button(`fight:decline:${fight.id}`, "Withdraw"), open)], COLOR.quiet)
      : card(title, `**${plain(them.player)}** has challenged you.`, [row(button(`fight:accept:${fight.id}`, "Accept", ButtonStyle.Success), button(`fight:decline:${fight.id}`, "Decline", ButtonStyle.Danger), open)]);
  if (fight.turnCharacterId !== me.characterId) return card(title, `Round ${fight.round}. Waiting for **${plain(them.name)}** to move.`, [row(button(`fight:look:${fight.id}`, "Refresh"), button(`fight:yield:${fight.id}`, "Yield"), open)], COLOR.quiet);
  return card(title, `Round ${fight.round}. **${mine.length > 1 ? `${plain(me.name)} moves.` : "Your turn."}** Moves count at once. To write the scene around one, play it from the thread.${isUnderdog(me, [them]) ? `\n\n${plain(them.name)} is ${apart(sizeOf(them) - sizeOf(me))} bigger. You have **${leverageOf(me)}** leverage, and you can spend it from the thread.` : ""}`, await moves(viewer, fight, me, open));
}

async function moves(viewer: Viewer, fight: OpenEncounter, me: OpenEncounter["fighters"][number], open: ReturnType<typeof link>) {
  const abilities = me.abilities.filter(isMove);
  const foes = fight.fighters.filter((f) => f !== me);
  const items = await db.inventory.findMany({ where: { userId: viewer.id, quantity: { gt: 0 }, item: { type: "CONSUMABLE" } }, include: { item: true }, take: 25 });
  const rows: Row[] = [
    row(
      button(`fight:strike:${fight.id}`, "Strike", ButtonStyle.Danger),
      ...abilities.map((a) => {
        const problem = whyNotAlone(me, a);
        return button(`fight:ability:${fight.id}:${a.id}`, `${clip(a.name, 48)} (${problem ? problem.charAt(0).toLowerCase() + problem.slice(1) : `${energyCost(a, me.weaknesses)} energy`})`, ButtonStyle.Primary, problem !== null);
      }),
      button(`fight:defend:${fight.id}`, `Defend (+${defendRestores(me)} energy)`),
      ...(whyNoPlan(me, foes) === null ? [button(`fight:prepare:${fight.id}`, "Prepare")] : []),
    ),
  ];
  if (items.length && me.hp < me.maxHp) rows.push(row(new StringSelectMenuBuilder().setCustomId(`fight:item:${fight.id}`).setPlaceholder("Use an item").addOptions(items.map((h) => ({ label: `${h.item.name} × ${h.quantity}`.slice(0, 100), description: `Heals up to ${h.item.value} HP`, value: h.itemId })))));
  rows.push(row(button(`fight:yield:${fight.id}`, "Yield"), open));
  return rows;
}

type Move = Parameters<typeof resolve>[1]["action"];

async function play(viewer: Viewer, encounterId: string, action: Move) {
  const found = await db.encounter.findUnique({ where: { id: encounterId }, select: { turnCharacterId: true, combatants: { select: { characterId: true, playedById: true, character: { select: { userId: true } } } } } });
  const mine = found && sideOf(found, viewer.id);
  const theirs = found?.combatants.find((c) => c !== mine);
  if (!mine || !theirs) throw new ApiError(403, "You are not in this fight. I admire the enthusiasm.");
  const { log } = await resolve(viewer, { encounterId, attackerId: mine.characterId, defenderId: theirs.characterId, action, narration: "" });
  return panel(viewer, encounterId, `${turnLine(log)}${log.winnerName ? ` **${plain(log.winnerName)}** wins the fight.` : log.events?.some((e) => e.type === "time") ? " Nobody wins this one." : ""}`);
}

async function replay(viewer: Viewer | null, encounterId: string, page: number): Promise<Card> {
  const fight = await db.encounter.findFirst({ where: { id: encounterId, kind: "DUEL", thread: visibleThreads(viewer) }, include: { thread: { select: { id: true, title: true } }, combatants: { include: { character: { select: { name: true, alias: true } } } } } });
  if (!fight) throw new ApiError(404, "I have no record of that fight.");
  const turns = await db.post.findMany({ where: { threadId: fight.threadId, kind: "COMBAT", combatLog: { path: ["encounterId"], equals: fight.id } }, orderBy: { createdAt: "asc" }, select: { combatLog: true } });
  const { at: now, pages, items } = pageOf(turns.map((t) => t.combatLog as unknown as CombatLog), page, 8);
  return {
    embeds: [
      embed(fight.combatants.sort((a, b) => Number(b.challenger) - Number(a.challenger)).map((c) => plain(calledBy(c.character))).join(" against "), COLOR.red)
        .setURL(at(`/threads/${fight.thread.id}`))
        .setDescription([`In **${plain(fight.thread.title)}**, ${count(turns.length, "turn")}.`, ...items.map((l) => `${turnLine(l)} ${l.target.hp !== l.target.hpBefore ? `${plain(l.target.name)}: ${l.target.hpBefore} to ${l.target.hp} HP.` : ""}`)].join("\n"))
        .addFields(now === pages ? fight.combatants.map((c) => cornerField({ ...c, name: calledBy(c.character) }, c.characterId === fight.winnerId ? "🏆 " : "")) : []),
    ],
    components: turner("fight", now, pages, [encounterId]),
  };
}

export const combatPages: Pages = { fight: ([id], page, viewer) => replay(viewer, id, page) };

const share = "Let everyone in the channel see the answer";

export const combat: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("combat")
        .setDescription("Fights on the forum, played from here")
        .addSubcommand((s) => s.setName("show").setDescription("Your open fights, with buttons to take your turn"))
        .addSubcommand((s) => s.setName("skirmishes").setDescription("Team fights: who still needs people, and what is going on"))
        .addSubcommand((s) =>
          s
            .setName("start")
            .setDescription("Challenge another character in a thread")
            .addStringOption((o) => o.setName("opponent").setDescription("Who you want to face").setRequired(true).setAutocomplete(true))
            .addStringOption((o) => o.setName("thread").setDescription("The thread where it happens").setRequired(true).setAutocomplete(true))
            .addStringOption((o) => o.setName("as").setDescription("Who you are playing. Leave empty for your main").setAutocomplete(true)),
        )
        .addSubcommand((s) => s.setName("log").setDescription("Replay a fight turn by turn").addStringOption((o) => o.setName("fight").setDescription("Which one").setRequired(true).setAutocomplete(true)).addBooleanOption((o) => o.setName("share").setDescription(share))),
      complete: async (i, viewer) => {
        const { name, value } = i.options.getFocused(true);
        if (name === "opponent") return characterChoices(viewer, value, "others");
        if (name === "as") return viewer ? characterChoices(viewer, value, "ready") : [];
        if (name === "thread") return threadChoices(viewer, value);
        const like = { contains: value, mode: "insensitive" as const };
        const fights = await db.encounter.findMany({ where: { kind: "DUEL", status: { in: ["ACTIVE", "ENDED"] }, AND: [{ thread: visibleThreads(viewer) }], OR: [{ thread: { title: like } }, { combatants: { some: { character: { OR: [{ name: like }, { alias: like }] } } } }] }, orderBy: { updatedAt: "desc" }, take: 25, include: { thread: { select: { title: true } }, combatants: { include: { character: { select: { name: true, alias: true } } } } } });
        return fights.map((f) => choice(`${f.combatants.map((c) => calledBy(c.character)).join(" against ")}, ${f.thread.title}`, f.id));
      },
      actions: {
        show: act({
          who: "linked",
          run: async (_, viewer) => {
            const fights = await myFights(viewer.id);
            const bigger = fights.length === 0 ? (await Promise.all([bossTasks(viewer), skirmishTasks(viewer)])).flat().filter((t) => t.tone === "fight") : [];
            if (bigger.length > 0) return { content: `No duels, but something bigger wants you. Boss fights and skirmishes are played on the website.\n${bigger.map((t) => `• **${plain(t.title)}**`).join("\n")}`, components: [row(...bigger.slice(0, 5).map((t) => link(t.href, clip(t.title, 80))))] };
            if (fights.length === 0) return "You have no fights on. Peace in our time. Start one with `/combat start`.";
            const myTurn = (f: (typeof fights)[number]) => sideOf(f, viewer.id)?.characterId === f.turnCharacterId;
            const [first] = [...fights].sort((a, b) => Number(myTurn(b)) - Number(myTurn(a)));
            const shown = await panel(viewer, first.id);
            if (fights.length === 1) return shown;
            const pick = new StringSelectMenuBuilder().setCustomId("fight:pick").setPlaceholder("Your other fights").addOptions(fights.map((f) => ({ label: `${f.combatants.map((c) => calledBy(c.character)).join(" against ")}${myTurn(f) ? ", your turn" : ""}`.slice(0, 100), value: f.id })));
            return { ...shown, components: [...shown.components!, row(pick)] };
          },
        }),
        skirmishes: act({ who: "anyone", run: (_, viewer) => skirmishesCard(viewer) }),
        start: act({
          who: "member",
          run: async (i, viewer) => {
            const me = await findCharacter(viewer, i.options.getString("as"), "ready");
            const them = await findCharacter(viewer, i.options.getString("opponent", true), "others");
            const thread = await findThread(viewer, i.options.getString("thread", true));
            const { first } = await challenge(viewer, { threadId: thread.id, attackerId: me.id, defenderId: them.id });
            // You play both sides against an NPC of your own, or one of the forum's.
            if (first) return { content: `**${plain(calledBy(me))}** against **${plain(calledBy(them))}** in **${plain(thread.title)}**. You play both sides, and **${plain(first)}** goes first. Take the turns with \`/combat show\`, or write them in the thread.`, components: [row(link(`/threads/${thread.id}#fight`, "Open the thread"))] };
            return { content: `**${plain(calledBy(me))}** has challenged **${plain(calledBy(them))}** in **${plain(thread.title)}**. I have informed them, and I will keep score.`, components: [row(link(`/threads/${thread.id}#fight`, "Open the thread"))] };
          },
        }),
        log: act({
          who: "anyone",
          run: async (i, viewer) => {
            const id = i.options.getString("fight", true);
            if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "Pick a fight from the list as you type.");
            return replay(i.options.getBoolean("share") ? null : viewer, id, 1);
          },
        }),
      },
    },
  ],
  presses: {
    "fight:pick": { who: "linked", run: (i, _, viewer) => panel(viewer, (i as StringSelectMenuInteraction).values[0]) },
    "fight:look": { who: "linked", run: (_, [id], viewer) => panel(viewer, id) },
    "fight:accept": { who: "member", run: async (_, [id], viewer) => { const { first } = await respond(viewer, { encounterId: id, accept: true }); return panel(viewer, id, `The fight is on. **${plain(first!)}** goes first.`); } },
    "fight:decline": { who: "linked", run: async (_, [id], viewer) => { await respond(viewer, { encounterId: id, accept: false }); return panel(viewer, id, "The fight is off. Discretion, as they say."); } },
    "fight:strike": { who: "member", run: (_, [id], viewer) => play(viewer, id, { type: "strike" }) },
    "fight:defend": { who: "member", run: (_, [id], viewer) => play(viewer, id, { type: "defend" }) },
    "fight:prepare": { who: "member", run: (_, [id], viewer) => play(viewer, id, { type: "prepare" }) },
    "fight:ability": { who: "member", run: (_, [id, abilityId], viewer) => play(viewer, id, { type: "ability", abilityId }) },
    "fight:item": { who: "member", run: (i, [id], viewer) => play(viewer, id, { type: "item", itemId: (i as StringSelectMenuInteraction).values[0] }) },
    "fight:yield": { who: "linked", run: async (_, [id]) => ({ content: "Yield? That gives the other side the win.", embeds: [], components: [row(button(`fight:lose:${id}`, "Yes, yield", ButtonStyle.Danger), button(`fight:look:${id}`, "Keep fighting"))] }) },
    "fight:lose": { who: "linked", run: (_, [id], viewer) => play(viewer, id, { type: "yield" }) },
  },
};
