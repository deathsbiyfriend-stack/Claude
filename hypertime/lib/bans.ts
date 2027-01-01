import { ApiError } from "./api";
import { endFight } from "./combat";
import { leaveFights } from "./leave-fights";
import { db } from "./db";
import { audit } from "./moderation";
import { endSessions } from "./realtime";
import type { Viewer } from "./roles";
import { activeBan, whyNotBan } from "./ban-rules";

const DAY = 24 * 60 * 60_000;

async function bannable(viewer: Viewer, userId: string) {
  const target = await db.user.findUnique({ where: { id: userId }, select: { id: true, role: true } });
  if (!target) throw new ApiError(404, "That player no longer exists.");
  const why = whyNotBan(viewer, target);
  if (why) throw new ApiError(403, why);
  return target;
}

/** Signs the player out everywhere, keeps them out, and closes any fight they would leave hanging. */
export async function banUser(viewer: Viewer, input: { userId: string; days: number | null; reason: string }) {
  const target = await bannable(viewer, input.userId);
  const until = input.days === null ? null : new Date(Date.now() + input.days * DAY);
  await db.$transaction([
    db.ban.updateMany({ where: { userId: target.id, ...activeBan() }, data: { liftedAt: new Date() } }),
    db.ban.create({ data: { userId: target.id, byId: viewer.id, reason: input.reason, until } }),
  ]);
  const length = input.days === null ? "Permanently" : `For ${input.days} ${input.days === 1 ? "day" : "days"}`;
  await audit(viewer.id, { targetType: "USER", targetId: target.id, action: "BAN", comment: `${length}. ${input.reason}` });
  endSessions(target.id);

  const fights = await db.encounter.findMany({ where: { kind: "DUEL", status: { in: ["CHALLENGED", "ACTIVE"] }, combatants: { some: { OR: [{ playedById: target.id }, { character: { userId: target.id } }] } } }, select: { id: true } });
  // One may finish on its own in the meantime, which is fine.
  for (const fight of fights) await endFight(viewer, fight.id).catch((error) => void (error instanceof ApiError || console.error(error)));
  // A skirmish goes on without them, and so does a boss fight without a hero. Without its Nemesis it does not. They stay
  // a Nemesis: a ban can be over tomorrow.
  await leaveFights((await db.character.findMany({ where: { userId: target.id }, select: { id: true } })).map((c) => c.id), { stays: true });
}

export async function liftBan(viewer: Viewer, userId: string) {
  await bannable(viewer, userId);
  const { count } = await db.ban.updateMany({ where: { userId, ...activeBan() }, data: { liftedAt: new Date() } });
  if (count === 0) throw new ApiError(409, "That player is not banned.");
  await audit(viewer.id, { targetType: "USER", targetId: userId, action: "UNBAN" });
}
