import { db } from "../db";
import { calledBy } from "../cards/view";
import { SCALE } from "../scale/rules";
import { published } from "./pulse";
import { readPhoneSwitches } from "./state";
import { tagsIn } from "./words";

/**
 * The three news desks report what really happens on the forum: fights, new stories, Fixed Points and new faces. A
 * headline carries no names of threads, because those can change: the link under it always shows the title as it is now.
 */
const HOUR = 60 * 60_000;
/** News is only news while there is not too much of it. */
export const HEADLINES_AN_HOUR = 6;

type Desk = "dailyplanet" | "gothamgazette" | "wgbsofficial";
type Story = { key: string; desk: Desk; text: string; threadId?: string; timelineEventId?: string; comicRunId?: string };

/** The same event always gets the same line, and two in a row rarely do. */
export function pick(lines: string[], key: string) {
  let sum = 0;
  for (const c of key) sum = (sum * 31 + c.charCodeAt(0)) >>> 0;
  return lines[sum % lines.length];
}

async function report(story: Story) {
  if (!(await readPhoneSwitches()).newsroom) return null;
  const desk = await db.phoneAccount.findFirst({ where: { handleNorm: story.desk, characterId: null, closedAt: null }, select: { id: true } });
  if (!desk) return null;
  if ((await db.pulsePost.count({ where: { newsKey: { not: null }, NOT: { newsKey: { startsWith: "welcome:" } }, createdAt: { gt: new Date(Date.now() - HOUR) } } })) >= HEADLINES_AN_HOUR) return null;
  const { count } = await db.pulsePost.createMany({ data: [{ authorId: desk.id, content: story.text, tags: tagsIn(story.text), newsKey: story.key, threadId: story.threadId, timelineEventId: story.timelineEventId, comicRunId: story.comicRunId }], skipDuplicates: true });
  if (count === 0) return null;
  const { id } = await db.pulsePost.findUniqueOrThrow({ where: { newsKey: story.key }, select: { id: true } });
  await published(id);
  return id;
}
/** The news must never get in the way of what it is about. */
const quietly = (work: Promise<unknown>) => work.then(() => undefined, (e) => console.error("The newsroom:", e));

const named = { select: { name: true, alias: true, phone: { select: { handle: true, closedAt: true } } } } as const;
/** By their handle, so that the headline leads to them, and they hear about it. */
const onRecord = (c: { name: string; alias: string | null; phone: { handle: string; closedAt: Date | null } | null }) => (c.phone && !c.phone.closedAt ? `@${c.phone.handle}` : calledBy(c));

export const LINES = {
  thread: {
    gothamgazette: (who: string, place: string) => [
      `Something has started in ${place} tonight. Witnesses name ${who}.`,
      `${who} was seen in ${place} after dark. The Gazette has sent somebody who runs quickly.`,
      `One name in the night editor’s notebook: ${who}. Location: ${place}. The rest is still being written.`,
      `Police scanners are busy in ${place}, and ${who} is in the middle of it.`,
    ],
    dailyplanet: (who: string, place: string) => [
      `Reports are coming in from ${place}. At the centre of them: ${who}.`,
      `On the record: ${who} was in ${place} today, and something has begun.`,
      `Our newsroom is following events in ${place}, where ${who} has been sighted. More as we get it.`,
      `${place} has a new story, and ${who} is on the front page of it.`,
    ],
  },
  won: (winner: string, loser: string, round: number) => [
    `It is over. ${winner} has beaten ${loser}${round > 1 ? ` in round ${round}` : ""}. #FightNight`,
    `Our viewers are still calling in: ${winner} stood, ${loser} did not. #FightNight`,
    `Final result: ${winner} defeats ${loser}. We have the pictures. #FightNight`,
    `Down goes ${loser}. ${winner} walks away, and our helicopter pilot would like the rest of the day off. #FightNight`,
  ],
  yielded: (winner: string, loser: string) => [`${loser} has yielded to ${winner}. Knowing when to stop is a power too. #FightNight`, `No knockout tonight: ${loser} gave way, and ${winner} takes it. #FightNight`],
  upset: (winner: string, loser: string) => [
    `Read that again: ${winner} has beaten ${loser}. Nobody here had that on their card. #FightNight`,
    `On paper this was no contest. ${winner} does not seem to have read the paper. ${loser} is down. #FightNight`,
    `Size is not everything. ${winner} took on ${loser}, and won. We are still watching the recording. #FightNight`,
  ],
  allOut: (who: string) => [
    `People who were there say that ${who} did not hold back tonight. Nobody in this newsroom can remember that ever happening.`,
    `There is a crater where ${who} stopped being careful. We have asked for a comment.`,
    `The question everybody is asking: what does it take to make ${who} hit that hard?`,
  ],
  drew: (a: string, b: string) => [`${a} and ${b} fought until the clock ran out. Neither of them went down. #FightNight`, `Nobody won, and nobody would say they lost: ${a} against ${b} ends in a draw. #FightNight`],
  fell: (who: string, heroes: string, rounds: number) => [
    `${who} has been stopped after ${rounds} rounds. Standing where they fell: ${heroes}. #BossFight`,
    `Breathe out. ${heroes} did what nobody was sure could be done, and ${who} is finished. For now. #BossFight`,
    `We are getting word that it is over. ${who} is down, and ${heroes} can hardly stand up themselves. #BossFight`,
  ],
  stood: (who: string, heroes: string, rounds: number) => [
    `${heroes} went in. ${who} came out. We will bring you more when we can bear to. #BossFight`,
    `${who} is still standing after ${rounds} rounds, and nobody else is. Please stay indoors. #BossFight`,
    `The count is in: ${heroes} on one side, ${who} on the other, and one of them left on their feet. It was not the heroes. #BossFight`,
  ],
  fled: (who: string, heroes: string) => [`${who} is gone. ${heroes} are still looking at the place where they stood. #BossFight`, `No winner tonight. ${who} slipped away from ${heroes}, and somebody is going to lose sleep over it. #BossFight`],
  fixed: () => [
    "The history books have a new line, and it is written in ink. This always happened, and it always will. #TimeStream",
    "For the record, and for every version of it: this is a Fixed Point now. #TimeStream",
    "Our archive has checked twice. However you tell the story, this is in it. #TimeStream",
  ],
  comic: (who: string | null) =>
    who
      ? [
          `Somebody has turned it into a comic, and ${who} ${who.includes(" and ") ? "are" : "is"} in it. The first copies are on the rack. #NewComicDay`,
          `Our arts desk has not looked up in an hour. There is a new comic out, starring ${who}. #NewComicDay`,
          `At the newsstand this morning: ${who}, in full colour, and nobody who bought it is talking. #NewComicDay`,
        ]
      : ["There is a new comic on the rack, and a queue in front of it. #NewComicDay", "Our arts desk has not looked up in an hour. A new comic is out. #NewComicDay"],
  face: (who: string, name: string) => [`A new face in the story: ${name}. Find them on Pulse as ${who}. #NewInTown`, `Remember the name ${name}. You can say hello to ${who} from today. #NewInTown`, `${name} has arrived, and ${who} is online. Our style guide has been updated. #NewInTown`],
};

export const newStory = (threadId: string) =>
  quietly(
    (async () => {
      const thread = await db.thread.findUnique({ where: { id: threadId }, select: { category: true, posts: { where: { isOpening: true, moderationStatus: "APPROVED" }, take: 1, select: { character: named } } } });
      const speaker = thread?.posts[0]?.character;
      const board = thread && speaker && (await db.board.findUnique({ where: { slug: thread.category }, select: { name: true, inCharacter: true } }));
      if (!thread || !speaker || !board?.inCharacter) return;
      const desk = thread.category === "gotham" ? "gothamgazette" : "dailyplanet";
      const key = `thread:${threadId}`;
      await report({ key, desk, threadId, text: `${pick(LINES.thread[desk](onRecord(speaker), board.name), key)} #${board.name.replace(/[^\p{L}\p{N}]+/gu, "")}` });
    })(),
  );

export const fightOver = (encounterId: string, how: "won" | "yielded" | "drew") =>
  quietly(
    (async () => {
      const fight = await db.encounter.findUnique({ where: { id: encounterId, kind: "DUEL" }, select: { threadId: true, winnerId: true, round: true, combatants: { orderBy: { challenger: "desc" }, select: { characterId: true, scale: true, shift: true, character: { select: { ...named.select, isNpc: true } } } } } });
      // Beating up the hired help is not news.
      if (!fight || fight.combatants.length < 2 || fight.combatants.some((c) => c.character.isNpc)) return;
      const key = `fight:${encounterId}`;
      const [a, b] = fight.combatants;
      const winner = fight.winnerId === b.characterId ? b : a;
      const loser = winner === a ? b : a;
      const names = [onRecord(winner.character), onRecord(loser.character)] as const;
      const size = (c: (typeof fight.combatants)[number]) => (c.scale ?? 0) + c.shift;
      await report({ key, desk: "wgbsofficial", threadId: fight.threadId, text: pick(fight.winnerId === null || how === "drew" ? LINES.drew(...names) : how === "yielded" ? LINES.yielded(...names) : size(loser) - size(winner) >= SCALE.underdog ? LINES.upset(...names) : LINES.won(...names, fight.round), key) });
    })(),
  );

/** Somebody who never kills went all out on somebody far smaller. People talk about that. */
export const wentAllOut = (encounterId: string, characterId: string) =>
  quietly(
    (async () => {
      const [fight, c] = await Promise.all([db.encounter.findUnique({ where: { id: encounterId }, select: { threadId: true } }), db.character.findUnique({ where: { id: characterId }, select: { ...named.select, isNpc: true } })]);
      if (!fight || !c || c.isNpc) return;
      const key = `allout:${encounterId}:${characterId}`;
      await report({ key, desk: "dailyplanet", threadId: fight.threadId, text: pick(LINES.allOut(onRecord(c)), key) });
    })(),
  );

/** A Nemesis is always news, whoever they were before. */
export const bossOver = (fightId: string) =>
  quietly(
    (async () => {
      const fight = await db.bossFight.findUnique({ where: { id: fightId }, select: { outcome: true, rounds: true, encounter: { select: { threadId: true } }, nemesis: named, roster: { where: { score: { gt: 0 } }, orderBy: { score: "desc" }, select: { character: named } } } });
      if (!fight?.nemesis || !fight.outcome || fight.outcome === "CANCELLED" || fight.roster.length === 0) return;
      const key = `boss:${fightId}`;
      const heroes = new Intl.ListFormat("en-GB", { type: "conjunction" }).format(fight.roster.map((r) => onRecord(r.character)));
      const who = onRecord(fight.nemesis);
      const lines = fight.outcome === "HEROES" ? LINES.fell(who, heroes, fight.rounds) : fight.outcome === "NEMESIS" ? LINES.stood(who, heroes, fight.rounds) : LINES.fled(who, heroes);
      await report({ key, desk: "wgbsofficial", threadId: fight.encounter.threadId, text: pick(lines, key) });
    })(),
  );

export const fixedPoint = (eventId: string) => quietly(report({ key: `fixed:${eventId}`, desk: "dailyplanet", timelineEventId: eventId, text: pick(LINES.fixed(), eventId) }));

/** A new comic on the rack. What is only for adults does not go past everybody on the wall. */
export const newComic = (runId: string) =>
  quietly(
    (async () => {
      const run = await db.comicRun.findUnique({ where: { id: runId }, select: { codeRating: true, type: true, faction: true, issues: { orderBy: { issueNumber: "asc" }, take: 3, select: { thread: { select: { posts: { where: { moderationStatus: "APPROVED", characterId: { not: null } }, distinct: ["characterId"], take: 4, select: { character: named } } } } } } } });
      if (!run || run.codeRating === "ADULTS_ONLY") return;
      const cast = [...new Set(run.issues.flatMap((i) => i.thread.posts.flatMap((p) => (p.character ? [onRecord(p.character)] : []))))].slice(0, 3);
      const key = `comic:${runId}`;
      const who = cast.length > 0 ? new Intl.ListFormat("en-GB", { type: "conjunction" }).format(cast) : null;
      const gotham = ["gotham-knights", "birds-of-prey", "red-hood-outlaws", "league-of-assassins"].includes(run.faction ?? "");
      await report({ key, desk: gotham ? "gothamgazette" : "dailyplanet", comicRunId: runId, text: pick(LINES.comic(who), key) });
    })(),
  );

export const newFace = (characterId: string) =>
  quietly(
    (async () => {
      const c = await db.character.findUnique({ where: { id: characterId }, select: { ...named.select, memberships: { orderBy: { place: "asc" }, take: 1, select: { faction: { select: { slug: true } } } } } });
      if (!c?.phone || c.phone.closedAt) return;
      const key = `face:${characterId}`;
      const gotham = ["gotham-knights", "birds-of-prey", "red-hood-outlaws", "league-of-assassins"].includes(c.memberships[0]?.faction.slug ?? "");
      await report({ key, desk: gotham ? "gothamgazette" : "dailyplanet", text: pick(LINES.face(`@${c.phone.handle}`, calledBy(c)), key) });
    })(),
  );
