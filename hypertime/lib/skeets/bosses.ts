import type { Prisma } from "../../generated/prisma/client";
import type { BossOutcome } from "../../generated/prisma/enums";
import { db } from "../db";
import { visibleThreads } from "../forum";
import { effectLine } from "../nemesis/arena";
import type { BossEvent, BossLog } from "../nemesis/engine";
import { hoursWords, readArena, readSaved, type Saved } from "../nemesis/fights";
import { readFile, shiftLine, TIERS, wayLine, whenLine, spotLine, openFile, type OpenFile, type TierKey } from "../nemesis/file";
import type { FileQueue } from "../nemesis/nemesis";
import { bossEvent, bossHeadline, endWords, listOf, threat } from "../nemesis/words";
import type { TurnEvent } from "../combat-engine";
import { aside, at, button, calledBy, COLOR, embed, link, reviewButtons, row, withPicture, sizeWords, type Card } from "./cards";
import { bar, clip, count, plain } from "./text";

/** Boss fights, as Skeets tells them. */

const person = { select: { id: true, name: true, alias: true, portraitUrl: true } } as const;
export const bossSelect = {
  id: true,
  tier: true,
  nemesisId: true,
  nemesisName: true,
  file: true,
  arena: true,
  join: true,
  seats: true,
  hours: true,
  state: true,
  deadline: true,
  pausedAt: true,
  outcome: true,
  how: true,
  rounds: true,
  startedAt: true,
  endedAt: true,
  settledAt: true,
  updatedAt: true,
  owner: { select: { username: true } },
  nemesis: person,
  roster: { where: { status: { in: ["IN", "OUT"] } }, orderBy: { createdAt: "asc" }, select: { status: true, mvp: true, characterId: true, character: person } },
  encounter: { select: { id: true, threadId: true, thread: { select: { title: true } }, combatants: { select: { characterId: true, hp: true, maxHp: true } } } },
} satisfies Prisma.BossFightSelect;
export type BossRow = Prisma.BossFightGetPayload<{ select: typeof bossSelect }>;

/** Everything going on, and whatever ended since then. */
export const bossesSince = (since: Date) => db.bossFight.findMany({ where: { OR: [{ outcome: null }, { endedAt: { gt: since } }], encounter: { thread: visibleThreads(null) } }, orderBy: { createdAt: "asc" }, take: 50, select: bossSelect });

const PLAIN: TurnEvent["type"][] = ["status", "tick", "drain", "lost", "time", "regrow", "unfocused", "tide", "defied", "low"];
const said = (e: BossEvent, nemesis: string) => ((PLAIN as string[]).includes(e.type) ? aside(e as TurnEvent) : plain(bossEvent(e as Exclude<BossEvent, TurnEvent>, nemesis) ?? "") || null);

/** One move, in a line or two. */
export function bossLine(log: BossLog): string {
  const [hit] = log.hits;
  const done = log.hits.length > 1 ? `, and hits ${listOf(log.hits.map((h) => `${plain(h.target.name)} for **${h.damage}**`))}` : hit ? ` for **${hit.damage}** damage` : log.healed > 0 ? ` and brings back ${log.healed} HP` : "";
  // The clock's own work comes with the next post, and it is old news by then.
  return [`${plain(bossHeadline(log))}${done}.`, sizeWords(hit?.attack.gap, log.spent), log.guess && `“${plain(log.guess.text)}” ${log.guess.right ? "**was right**." : "was not it."}`, // Getting ready for something, and that it is coming, are the same news.
    ...log.events.filter((e) => e.type !== "telegraph").map((e) => said(e, log.nemesis))].filter(Boolean).join(" ");
}

const places = (n: number) => (n === 1 ? "one more" : `${n} more`);
export const boardLink = (threadId: string) => `/threads/${threadId}#fight`;
export const freePlaces = (f: Pick<BossRow, "seats" | "roster">) => f.seats - f.roster.filter((r) => r.status === "IN").length;

/** Before a fight: who it is against, and how many are still needed. */
export function callCard(f: BossRow): Card {
  const file = openFile(readFile(f.file));
  const arena = readArena(f.arena);
  const ready = f.roster.filter((r) => r.status === "IN");
  const free = freePlaces(f);
  const e = embed(`${plain(f.nemesisName)} needs an answer`, COLOR.red)
    .setURL(at(boardLink(f.encounter.threadId)))
    .setAuthor({ name: threat(f.tier as TierKey) })
    .setDescription([file.intro && `*${plain(clip(file.intro.replace(/\s+/g, " ").trim(), 500))}*`, `In **${plain(f.encounter.thread.title)}**, played by **${plain(f.owner.username)}**.`].filter(Boolean).join("\n\n"))
    .addFields(
      { name: "How to stop them", value: clip(["Bring them down", ...file.ways.map((w) => plain(wayLine(w)))].join("\n"), 1024) },
      { name: ready.length > 0 ? `Heroes, ${ready.length} of ${f.seats}` : "Heroes", value: ready.length > 0 ? clip(ready.map((r) => plain(calledBy(r.character))).join("\n"), 1024) : "Nobody yet", inline: true },
      { name: "Where", value: arena ? clip(`**${plain(arena.name)}**\n${arena.effects.map((x) => plain(effectLine(x))).join("\n")}`, 1024) : "Nowhere in particular", inline: true },
    )
    .setFooter({ text: [free > 0 ? `Room for ${places(free)}` : "Everybody is here", f.join === "APPROVAL" && "The Nemesis decides who comes in", f.join === "INVITE" && "By invitation", `Each side has ${hoursWords(f.hours)} for its turn`].filter(Boolean).join(". ") });
  return { embeds: [withPicture(e, f.nemesis?.portraitUrl)], components: [row(link(boardLink(f.encounter.threadId), free > 0 && f.join !== "INVITE" ? "Join the fight" : "See the fight"), button(`boss:watch:${f.id}`, "Tell me how it goes"))] };
}

/** Once a call is answered, only its first lines stay. */
export function callClosed(f: BossRow): Card {
  const began = Boolean(f.startedAt);
  const e = embed(began ? `The fight against ${plain(f.nemesisName)} has begun` : `The fight against ${plain(f.nemesisName)} was called off`, COLOR.quiet).setURL(at(boardLink(f.encounter.threadId)));
  if (began && f.roster.length > 0) e.setDescription(`${listOf(f.roster.map((r) => plain(calledBy(r.character))))} went to stop them.`);
  return { embeds: [e], components: [row(link(boardLink(f.encounter.threadId), began ? "Watch the fight" : "Open the thread"))] };
}

const TONE = { won: COLOR.green, stood: COLOR.red, fled: COLOR.quiet, off: COLOR.quiet } as const;
const health = (hp: number, maxHp: number, width = 10) => `${bar(hp, maxHp, width)} ${hp}/${maxHp} HP`;

function heroLine(f: BossRow, r: BossRow["roster"][number], saved: Saved | null) {
  const c = f.encounter.combatants.find((x) => x.characterId === r.characterId);
  const name = `${r.mvp ? "⭐ " : ""}${plain(calledBy(r.character))}`;
  if (!c || r.status === "OUT") return `~~${name}~~ left`;
  if (c.hp <= 0) return `💀 ${name} is down`;
  const moved = saved?.s.side === "HEROES" && !f.outcome && (saved.heroes[r.characterId]?.moved ?? 0) >= saved.s.round;
  return `${bar(c.hp, c.maxHp, 6)} ${name} ${c.hp}/${c.maxHp}${moved ? " ✓" : ""}`;
}

/** The scoreboard of a fight, with its last few moves. */
export function boardCard(f: BossRow, moves: BossLog[]): Card {
  const saved = readSaved(f.state);
  const over = f.outcome && endWords(f.outcome as BossOutcome, f.how, f.nemesisName);
  const boss = f.encounter.combatants.find((c) => c.characterId === f.nemesisId);
  const s = saved?.s;
  const phase = s && readFile(f.file).phases[s.phase];
  const coming = s?.telegraph && !over && `⚠️ **${plain(s.telegraph.ability)}** is coming. ${s.telegraph.needed - s.telegraph.taken} more damage breaks it.`;
  const clock = !over && (f.pausedAt ? "Paused for now." : s && f.deadline && `**${s.side === "HEROES" ? "The heroes move" : `${plain(f.nemesisName)} moves`}.** Time runs out <t:${Math.floor(f.deadline.getTime() / 1000)}:R>.`);
  const e = embed(over ? plain(over.title) : `Round ${s?.round ?? 1} against ${plain(f.nemesisName)}`, over ? TONE[over.tone] : COLOR.red)
    .setURL(at(boardLink(f.encounter.threadId)))
    .setAuthor({ name: threat(f.tier as TierKey) })
    .setDescription(clip([`In **${plain(f.encounter.thread.title)}**`, over && `${over.line} It took ${count(f.rounds, "round")}.`, clock, coming, ...moves.map((m) => `• ${bossLine(m)}`)].filter(Boolean).join("\n"), 3500));
  if (boss) e.addFields({ name: plain(clip(f.nemesisName, 80)), value: `${health(boss.hp, boss.maxHp)}${phase && s && !over ? `\nPhase ${s.phase + 1}: ${plain(phase.name)}${s.raging ? ". Past their breaking point" : ""}` : ""}` });
  if (f.roster.length > 0) e.addFields({ name: "Heroes", value: clip(f.roster.map((r) => heroLine(f, r, saved)).join("\n"), 1024) });
  return { embeds: [withPicture(e, f.nemesis?.portraitUrl)], components: [over ? row(link(boardLink(f.encounter.threadId), "Read the fight")) : row(link(boardLink(f.encounter.threadId), "Watch the fight"), button(`boss:watch:${f.id}`, "Tell me how it goes"))] };
}

/** Said once, when it is over. Changing a scoreboard makes no sound. */
export function endLine(f: BossRow) {
  const { title, line } = endWords(f.outcome as BossOutcome, f.how, f.nemesisName);
  const best = f.outcome === "HEROES" ? f.roster.find((r) => r.mvp) : null;
  return `**${plain(title)}.** ${line}${best ? ` **${plain(calledBy(best.character))}** did the most.` : ""}`;
}

/** The last moves of a fight, oldest first. */
export async function lastMoves(f: BossRow, take = 3) {
  const posts = await db.post.findMany({ where: { threadId: f.encounter.threadId, kind: "COMBAT", combatLog: { path: ["encounterId"], equals: f.encounter.id } }, orderBy: { createdAt: "desc" }, take, select: { combatLog: true } });
  return posts.reverse().map((p) => p.combatLog as unknown as BossLog);
}

// ---- Threat files

/** What a file says, in the fields of a card. Used for the moderators and for anybody who looks a Nemesis up. */
export function fileFields(file: OpenFile, arena: { name: string } | null, all: boolean) {
  const phases = file.phases.map((p, i) => `**${i + 1}. ${plain(p.name)}** ${[whenLine(p.when), p.shift && shiftLine(p.shift)].filter(Boolean).map((x) => plain(x as string)).join(". ")}`);
  const big = [file.telegraph && `Announced a turn ahead: ${plain(file.telegraph)}`, file.legendary.length > 0 && `Legendary: ${file.legendary.map(plain).join(", ")}`, file.rage && `Breaking point in round ${file.rage}`].filter(Boolean) as string[];
  return [
    { name: "How to stop them", value: ["Bring them down", ...file.ways.map((w) => `${plain(wayLine(w))}${w.how === "riddle" && all ? `: *${plain(clip(w.question, 200))}*` : ""}`)].join("\n") },
    file.weakPoints.length > 0 && { name: "Weak points", value: file.weakPoints.map((w) => `**${plain(w.name)}** ${plain(spotLine(w))}`).join("\n") },
    file.goals.length > 0 && { name: "Objectives", value: file.goals.map((g) => plain(g.name)).join("\n") },
    { name: "Phases", value: phases.join("\n") },
    big.length > 0 && { name: "The big ones", value: big.join("\n") },
    arena && { name: "Where", value: plain(arena.name) },
  ]
    .filter((x) => !!x)
    .map((x) => ({ name: x.name, value: clip(x.value, 1024) }));
}

export function threatReview(r: FileQueue[number]) {
  const { character: c, file } = r;
  const wrong = r.problems.map((p) => p.message);
  const e = embed(`${plain(c.name)}, ${TIERS[file.tier].label}`, COLOR.blue)
    .setURL(at("/moderation?tab=nemesis"))
    .setAuthor({ name: `${r.owner.boosterTier > 0 ? "§ Booster. " : ""}Threat file${r.lastRequest ? ", sent in again" : ""}` })
    .setDescription(`${c.isNpc ? "An NPC" : "A character"} of **${plain(r.owner.username)}**, ${c.total} points. Sent in <t:${Math.floor(r.submittedAt.getTime() / 1000)}:R>.\n\n*${plain(clip(file.intro.replace(/\s+/g, " ").trim(), 900))}*`)
    .addFields(fileFields(openFile(file), r.arena, true));
  if (wrong.length > 0) e.addFields({ name: "⚠️ Anomaly detected", value: clip(plain(wrong.join(" ")), 1024) });
  if (r.lastRequest) e.addFields({ name: "What was asked for last time", value: clip(plain(r.lastRequest), 700) });
  return { embeds: [withPicture(e, c.portraitUrl)], components: [reviewButtons("THREAT_FILE", r.id, r.updatedAt, "/moderation?tab=nemesis")] };
}
