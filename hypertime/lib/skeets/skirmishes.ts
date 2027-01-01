import type { Prisma } from "../../generated/prisma/client";
import { db } from "../db";
import { visibleThreads } from "../forum";
import type { SkirmishEvent, SkirmishLog } from "../skirmish/engine";
import { namesOf, readSaved, type Saved } from "../skirmish/fights";
import { clockWords, endWords, skirmishEvent, skirmishHeadline, versus, type Ending } from "../skirmish/words";
import { supportLine } from "../support-words";
import type { TurnEvent } from "../combat-engine";
import { aside, at, calledBy, COLOR, embed, link, row, sizeWords, type Card } from "./cards";
import { bar, clip, count, plain } from "./text";

/** Skirmishes, as Skeets tells them. */
const person = { select: { id: true, name: true, alias: true } } as const;
export const skirmishSelect = {
  id: true,
  nameA: true,
  nameB: true,
  roomA: true,
  roomB: true,
  join: true,
  hours: true,
  friendlyFire: true,
  state: true,
  deadline: true,
  pausedAt: true,
  outcome: true,
  how: true,
  rounds: true,
  coins: true,
  startedAt: true,
  endedAt: true,
  settledAt: true,
  updatedAt: true,
  owner: { select: { username: true } },
  seats: { where: { status: { in: ["IN", "OUT"] } }, orderBy: { createdAt: "asc" }, select: { side: true, status: true, mvp: true, characterId: true, character: person } },
  encounter: { select: { id: true, threadId: true, thread: { select: { title: true } }, combatants: { select: { characterId: true, hp: true, maxHp: true } } } },
} satisfies Prisma.SkirmishSelect;
export type SkirmishRow = Prisma.SkirmishGetPayload<{ select: typeof skirmishSelect }>;

/** Everything going on, and whatever ended since then. */
export const skirmishesSince = (since: Date) => db.skirmish.findMany({ where: { OR: [{ outcome: null }, { endedAt: { gt: since } }], encounter: { thread: visibleThreads(null) } }, orderBy: { createdAt: "asc" }, take: 50, select: skirmishSelect });

const SIDES = ["A", "B"] as const;
const TURN: TurnEvent["type"][] = ["status", "tick", "drain", "lost", "regrow", "unfocused", "tide", "defied", "low"];
const said = (e: SkirmishEvent) => ((TURN as string[]).includes(e.type) ? aside(e as TurnEvent) : e.type === "round" ? null : e.type === "time" ? "The rounds are over." : plain(skirmishEvent(e as Exclude<SkirmishEvent, TurnEvent>)));

/** One move, in a line or two. */
export function skirmishLine(log: SkirmishLog): string {
  if (log.action === "start") return "The fight began.";
  if (log.action === "end") return log.events.map(said).filter(Boolean).join(" ") || "The fight is over.";
  const done = log.hits.length > 1 ? `, for ${log.hits.map((h) => `**${h.damage}** on ${plain(h.target.name)}`).join(", ")}` : log.hits[0] ? ` for **${log.hits[0].damage}** damage` : log.healed > 0 && !log.support ? ` and brings back ${log.healed} HP` : "";
  const first = log.support ? plain(supportLine(log.actor.name, log.move, log.support)) : `${plain(skirmishHeadline(log))}${done}.`;
  return [first, sizeWords(log.hits[0]?.attack.gap, log.spent), ...log.events.map(said)].filter(Boolean).join(" ");
}

const board = (f: SkirmishRow) => `/threads/${f.encounter.threadId}#fight`;
const people = (f: SkirmishRow, side: "A" | "B") => f.seats.filter((s) => s.side === side);
const room = (f: SkirmishRow) => f.roomA + f.roomB - f.seats.filter((s) => s.status === "IN").length;
export const canWalkIn = (f: SkirmishRow) => f.join === "OPEN" && room(f) > 0;

/** Before one begins: who is in, and how many places are left. */
export function callCard(f: SkirmishRow): Card {
  const names = namesOf(f);
  const free = room(f);
  const e = embed(plain(versus(names)), COLOR.gold)
    .setURL(at(board(f)))
    .setAuthor({ name: "Skirmish" })
    .setDescription(`In **${plain(f.encounter.thread.title)}**, opened by **${plain(f.owner.username)}**.`)
    .addFields(
      SIDES.map((side) => {
        const there = people(f, side).filter((s) => s.status === "IN");
        return { name: clip(`${plain(names[side])}, ${there.length} of ${side === "A" ? f.roomA : f.roomB}`, 256), value: there.length > 0 ? clip(there.map((s) => plain(calledBy(s.character))).join("\n"), 1024) : "Nobody yet", inline: true };
      }),
    )
    .setFooter({ text: [free > 0 ? `Room for ${free === 1 ? "one" : free} more` : "Everybody is here", clockWords(f.hours), f.friendlyFire && "Friendly fire"].filter(Boolean).join(". ") });
  return { embeds: [e], components: [row(link(board(f), canWalkIn(f) ? "Pick a side" : "See the skirmish"))] };
}

/** Once a call is answered, only its first line stays. */
export function callClosed(f: SkirmishRow): Card {
  return { embeds: [embed(`${plain(versus(namesOf(f)))} ${f.startedAt ? "has begun" : "was called off"}`, COLOR.quiet).setURL(at(board(f)))], components: [row(link(board(f), f.startedAt ? "Watch the fight" : "Open the thread"))] };
}

function line(f: SkirmishRow, s: SkirmishRow["seats"][number], saved: Saved | null) {
  const c = f.encounter.combatants.find((x) => x.characterId === s.characterId);
  const name = `${s.mvp ? "⭐ " : ""}${plain(calledBy(s.character))}`;
  const now = saved?.fighters[s.characterId];
  if (!c || s.status === "OUT" || now?.state === "OUT") return `~~${name}~~ gave up`;
  if (c.hp <= 0) return `💀 ${name} is down`;
  const moved = saved && !f.outcome && now && now.moved >= saved.s.round;
  return `${bar(c.hp, c.maxHp, 6)} ${name} ${c.hp}/${c.maxHp}${moved ? " ✓" : ""}`;
}

/** The scoreboard, with the last few moves. */
export function boardCard(f: SkirmishRow, moves: SkirmishLog[]): Card {
  const names = namesOf(f);
  const saved = readSaved(f.state);
  const over = f.outcome && endWords(f.outcome as Ending, f.how, names);
  const s = saved?.s;
  const clock = !over && (f.pausedAt ? "Paused for now." : s && `**${plain(names[s.side])} ${s.round === 1 && moves.length === 0 ? "opens" : "to move"}.**${f.deadline ? ` Time runs out <t:${Math.floor(f.deadline.getTime() / 1000)}:R>.` : ""}`);
  const e = embed(over ? plain(over.title) : `Round ${s?.round ?? 1}: ${plain(versus(names))}`, over ? (f.outcome === "DRAW" || f.outcome === "CANCELLED" ? COLOR.quiet : COLOR.green) : COLOR.red)
    .setURL(at(board(f)))
    .setAuthor({ name: "Skirmish" })
    .setDescription(clip([`In **${plain(f.encounter.thread.title)}**`, over && `${over.line} It took ${count(f.rounds, "round")}.`, clock, ...moves.map((m) => `• ${skirmishLine(m)}`)].filter(Boolean).join("\n"), 3500))
    .addFields(SIDES.map((side) => ({ name: clip(`${f.outcome === side ? "🏆 " : ""}${plain(names[side])}`, 256), value: clip(people(f, side).map((x) => line(f, x, saved)).join("\n") || "Nobody", 1024), inline: true })));
  return { embeds: [e], components: [row(link(board(f), over ? "Read the fight" : "Watch the fight"))] };
}

/** Said once, when it is over. Changing a scoreboard makes no sound. */
export function endLine(f: SkirmishRow) {
  const { title, line } = endWords(f.outcome as Ending, f.how, namesOf(f));
  const best = f.seats.find((s) => s.mvp);
  return `**${plain(title)}.** ${line}${best ? ` **${plain(calledBy(best.character))}** did the most.` : ""}${f.coins > 0 ? ` ${f.coins} coins for everybody who won it.` : ""}`;
}

/** The last moves of a fight, oldest first. */
export async function lastMoves(f: SkirmishRow, take = 4) {
  const posts = await db.post.findMany({ where: { threadId: f.encounter.threadId, kind: "COMBAT", combatLog: { path: ["encounterId"], equals: f.encounter.id } }, orderBy: { createdAt: "desc" }, take, select: { combatLog: true } });
  return posts.reverse().map((p) => p.combatLog as unknown as SkirmishLog);
}
