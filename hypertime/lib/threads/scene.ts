import { ApiError } from "../api";
import { db } from "../db";
import { visibleThreads } from "../forum";
import { notify, threadChanged } from "../notify";
import { takeToken } from "../rate-limit";
import type { Viewer } from "../roles";
import { playerOf, STILL_IN, WHOSE } from "./parts";
import { inWords, mayNudge, NUDGE } from "./turns";

/** What players do with their own place in a story: step out of it, come back, and ask the others to go on. */

async function place(viewer: Viewer, threadId: string, characterId: string) {
  const part = await db.threadParticipant.findFirst({ where: { threadId, characterId, thread: visibleThreads(viewer) }, select: { ...WHOSE, leftAt: true, nudgedAt: true, thread: { select: { title: true, locked: true } } } });
  if (!part) throw new ApiError(404, "That character has not written in this thread.");
  if (playerOf(part) !== viewer.id) throw new ApiError(403, "That is somebody else’s character.");
  return { ...part, name: part.character.alias || part.character.name };
}

/** Out of the scene, so nobody waits for them and it is never their turn. Writing again brings them back too. */
export async function stepOut(viewer: Viewer, threadId: string, characterId: string, out: boolean) {
  const part = await place(viewer, threadId, characterId);
  if ((part.leftAt !== null) !== out) await db.threadParticipant.update({ where: { threadId_characterId: { threadId, characterId } }, data: { leftAt: out ? new Date() : null } });
  threadChanged(threadId);
  return { out };
}

/** A friendly word to everybody this character is waiting for. */
export async function nudge(viewer: Viewer, threadId: string, characterId: string) {
  const part = await place(viewer, threadId, characterId);
  if (part.thread.locked) throw new ApiError(409, "This thread is locked.");
  const cast = await db.threadParticipant.findMany({ where: { threadId, ...STILL_IN }, select: { ...WHOSE, nudgedAt: true } });
  const behind = cast.filter((p) => playerOf(p) !== viewer.id && p.lastPostAt < part.lastPostAt);
  if (part.leftAt || behind.length === 0 || cast.some((p) => playerOf(p) !== viewer.id && p.lastPostAt > part.lastPostAt)) throw new ApiError(409, `${part.name} is not waiting for anybody here.`);
  if (!mayNudge(part)) throw new ApiError(409, part.nudgedAt ? `You have asked them already. You can ask again after ${NUDGE.restDays} days.` : `Give them a little time first. You can ask after ${NUDGE.afterDays} days.`);
  if (!takeToken(`nudge:${viewer.id}`, 10, 24 * 3_600_000)) throw new ApiError(429, "That is enough asking for one day.");
  // Only once, however often the button is pressed.
  const { count } = await db.threadParticipant.updateMany({ where: { threadId, characterId, nudgedAt: part.nudgedAt }, data: { nudgedAt: new Date() } });
  if (count === 0) throw new ApiError(409, "You have asked them already.");
  const people = Map.groupBy(behind, playerOf);
  for (const [userId, parts] of people) await notify(userId, { type: "THREAD", title: `${part.name} is waiting for ${inWords(parts.map((p) => p.character.alias || p.character.name))}`, body: `${viewer.username} would love to go on with "${part.thread.title}". If you are done with it, you can step out of the scene there.`, href: `/threads/${threadId}` });
  return { asked: people.size };
}
