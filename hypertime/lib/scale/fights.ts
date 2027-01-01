import { ApiError } from "../api";
import { calledBy } from "../cards/view";
import { db } from "../db";
import { audit } from "../moderation";
import { notify, threadChanged } from "../notify";
import { wentAllOut } from "../phone/newsroom";
import { isMod, type Viewer } from "../roles";
import type { AttackLog } from "../stats";
import { writtenLength } from "../writing-coins";
import { SCALE, SPOTLIGHT, type Effort } from "./rules";

/** Scales in fights that are going on, on the server: what was written for a Spotlight, going all out, and what the staff can do. */

/** The Spotlight is for writing, so there has to be some. */
export function assertEffort(how: Effort, narration: string) {
  if (!how.spotlight) return;
  const written = writtenLength(narration);
  if (written < SCALE.spotlightWords) throw new ApiError(422, `The ${SPOTLIGHT.label} is for a turn with at least ${SCALE.spotlightWords} characters of writing. This one has ${written}.`, { narration: `${SCALE.spotlightWords - written} characters to go.` });
}

/** Somebody who never kills did not hold back. The staff hears about it once in a fight, and so does the city. */
export async function noteAllOut(viewer: Viewer, fight: { encounterId: string; threadId: string; since: Date }, attacker: { characterId: string; name: string }, hits: { on: string; log: AttackLog | null }[]) {
  const on = hits.filter((h) => h.log?.gap?.broke).map((h) => h.on);
  if (on.length === 0) return;
  if (await db.moderationAction.count({ where: { action: "ALL_OUT", targetId: attacker.characterId, createdAt: { gte: fight.since } } })) return;
  const thread = await db.thread.findUnique({ where: { id: fight.threadId }, select: { title: true } });
  await audit(viewer.id, { targetType: "CHARACTER", targetId: attacker.characterId, action: "ALL_OUT", comment: `Against ${new Intl.ListFormat("en-GB", { type: "conjunction" }).format([...new Set(on)])}, in “${thread?.title ?? "a thread"}”` });
  await wentAllOut(fight.encounterId, attacker.characterId);
}

/** Red sunlight, a borrowed ring, a bad day: the staff changes how big somebody is, for this one fight and with a reason. */
export async function shiftFighter(viewer: Viewer, encounterId: string, input: { characterId: string; shift: number; note: string }) {
  if (!isMod(viewer)) throw new ApiError(403, "Only the staff can do that.");
  const { thread, name, players } = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM encounters WHERE id = ${encounterId}::uuid FOR UPDATE`;
    const fight = await tx.encounter.findUnique({ where: { id: encounterId }, include: { thread: { select: { id: true, title: true } }, combatants: { include: { character: { select: { name: true, alias: true, userId: true } } } } } });
    if (!fight || (fight.status !== "ACTIVE" && fight.status !== "CHALLENGED")) throw new ApiError(409, "That fight is over.");
    const row = fight.combatants.find((c) => c.characterId === input.characterId);
    if (!row) throw new ApiError(404, "They are not in this fight.");
    const players = [...new Set(fight.combatants.map((c) => c.playedById ?? c.character.userId))];
    if (players.includes(viewer.id) && viewer.role !== "ADMIN") throw new ApiError(403, "You are in this fight yourself, so somebody else has to decide that.");
    // One from before there were scales counts as the same size as everybody else in it.
    if (row.scale === null) throw new ApiError(409, "This fight began before there were scales, and plays on without them.");
    await tx.combatant.update({ where: { id: row.id }, data: { shift: input.shift, shiftNote: input.shift === 0 ? null : input.note } });
    return { thread: fight.thread, name: calledBy(row.character), players };
  });
  const what = input.shift === 0 ? "back to their own scale" : `${Math.abs(input.shift) === 10 ? "one step" : "two steps"} ${input.shift < 0 ? "smaller" : "bigger"}`;
  await audit(viewer.id, { targetType: "THREAD", targetId: thread.id, action: "SHIFT_SCALE", comment: `${name}, ${what}${input.note ? `: ${input.note}` : ""}` });
  await Promise.all(players.filter((id) => id !== viewer.id).map((id) => notify(id, { type: "COMBAT", title: input.shift === 0 ? `${name} is ${what}` : `${name} is ${what} in this fight`, body: input.note || `In "${thread.title}".`, href: `/threads/${thread.id}#fight` })));
  threadChanged(thread.id);
  return { shift: input.shift };
}
