import { ApiError } from "../api";
import { calledBy } from "../cards/view";
import { db, type Tx } from "../db";
import { payReview } from "../economy";
import { audit } from "../moderation";
import { notify, queueChanged } from "../notify";
import { isMod, type Viewer } from "../roles";
import type { Sheet } from "../sheet-diff";
import { MOST, suggestion, usualScale, type Named } from "./canon";
import { beyondPlayers, isRestraint, PLAIN_SCALE, RESTRAINTS, scaleName, type Restraint } from "./rules";

/**
 * Who is how big. A player says so on the sheet, where a moderator reads it. After that they can ask for something else
 * without leaving play, and the staff can set it for anybody. A fight that has begun goes on with what it began with.
 */
/** The scale a sheet comes with. Left out, somebody new gets what the list says, and everybody else keeps theirs. */
export function sheetScale(viewer: Viewer, input: Named & { scale?: number }, now?: number): number {
  const scale = input.scale ?? now ?? suggestion(input)?.scale ?? PLAIN_SCALE;
  if (scale === now || viewer.role === "ADMIN") return scale;
  if (beyondPlayers(scale)) throw new ApiError(403, "Cosmic and Abstract are for an admin to give.", { scale: "Only an admin can give this." });
  if (now !== undefined && beyondPlayers(now)) throw new ApiError(403, `${input.alias || input.name} has a scale that an admin gave them, so it stays as it is.`, { scale: "Only an admin can change this." });
  return scale;
}

/** Saves it, with everything that hangs on it. Whoever is beyond what players can be stands outside the ranking, and comes back in with a smaller scale. */
export async function saveScale(tx: Tx, id: string, scale: number, by: "LIST" | "STAFF", restraint?: Restraint | null) {
  const { reviewedSheet, stats } = await tx.character.findUniqueOrThrow({ where: { id }, select: { reviewedSheet: true, stats: { select: { scale: true } } } });
  const was = stats?.scale ?? PLAIN_SCALE;
  const sheet = reviewedSheet as Sheet | null;
  await tx.characterStats.update({ where: { characterId: id }, data: { scale } });
  await tx.character.update({
    where: { id },
    data: {
      scaleBy: by,
      scaleAsk: null,
      scaleAskWhy: null,
      scaleAskAt: null,
      ...(restraint && { restraint }),
      // It was not an edit, so the last reviewed sheet moves with it.
      ...(sheet && { reviewedSheet: { ...sheet, scale, ...(restraint && { restraint }) } }),
      ...(beyondPlayers(scale) ? { unranked: true } : beyondPlayers(was) ? { unranked: false } : {}),
    },
  });
  return was;
}

const gone = () => new ApiError(404, "That character does not exist.");
/** One at a time for each character. */
async function hold(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT 1 FROM characters WHERE id = ${id}::uuid FOR UPDATE`;
  const c = await tx.character.findUnique({ where: { id }, include: { stats: { select: { scale: true } } } });
  if (!c?.stats) throw gone();
  return { ...c, scale: c.stats.scale };
}

/** Staff only. Moderators go as far as players can be, and leave their own characters to somebody else. */
export async function setScale(viewer: Viewer, id: string, input: { scale: number; restraint?: Restraint | null; reason: string | null }) {
  if (!isMod(viewer)) throw new ApiError(403, "Only the staff can do that.");
  const { c, was } = await db.$transaction(async (tx) => {
    const c = await hold(tx, id);
    if (viewer.role !== "ADMIN") {
      if (c.userId === viewer.id && !c.isSystemNpc) throw new ApiError(403, "This one is yours. Ask for it like everybody else, and somebody else will decide.");
      if (beyondPlayers(input.scale) || beyondPlayers(c.scale)) throw new ApiError(403, "Only an admin can do that with Cosmic and Abstract.");
    }
    const was = await saveScale(tx, id, input.scale, "STAFF", input.restraint);
    const parts = [...(was !== input.scale ? [`From ${scaleName(was)} to ${scaleName(input.scale)}`] : []), ...(input.restraint && input.restraint !== c.restraint ? [RESTRAINTS[input.restraint].label] : []), ...(input.reason ? [input.reason] : [])];
    if (parts.length > 0) await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "CHARACTER", targetId: id, action: "SET_SCALE", comment: parts.join(". ") } });
    return { c, was };
  });
  if (c.scaleAsk !== null) queueChanged();
  // The forum’s NPCs belong to nobody in particular, so there is nobody to tell.
  if (was !== input.scale && !c.isSystemNpc && c.userId !== viewer.id)
    await notify(c.userId, { type: "MODERATION", title: `${calledBy(c)} is ${scaleName(input.scale)} now`, body: input.reason ?? `They were ${scaleName(was)} before. Their points have not changed.`, href: `/characters/${id}` });
  return { scale: input.scale };
}

/** A player would like another scale for somebody in play. What the built-in list says as well goes straight through. */
export async function askScale(viewer: Viewer, id: string, input: { scale: number; why: string }) {
  const done = await db.$transaction(async (tx) => {
    const c = await hold(tx, id);
    if (c.userId !== viewer.id || c.isSystemNpc || c.droppedAt) throw gone();
    if (!c.approved) throw new ApiError(409, `${calledBy(c)} is not in play yet, so change it on the sheet.`);
    if (c.scale === input.scale) throw new ApiError(409, `${calledBy(c)} is ${scaleName(input.scale)} already.`, { scale: "They have this one already." });
    if (beyondPlayers(input.scale)) throw new ApiError(403, "Cosmic and Abstract are for an admin to give.", { scale: "Only an admin can give this." });
    if (beyondPlayers(c.scale)) throw new ApiError(403, "An admin gave them this scale, so ask an admin to change it.");
    if (suggestion(c)?.scale === input.scale) {
      await saveScale(tx, id, input.scale, "LIST");
      return "SET" as const;
    }
    if (input.why.length < 20) throw new ApiError(422, "Say why, so that a moderator can decide.", { why: "A sentence or two: what have they done that shows it?" });
    await tx.character.update({ where: { id }, data: { scaleAsk: input.scale, scaleAskWhy: input.why, scaleAskAt: new Date() } });
    return "ASKED" as const;
  });
  queueChanged();
  return { status: done };
}
export async function withdrawScale(viewer: Viewer, id: string) {
  const { count } = await db.character.updateMany({ where: { id, userId: viewer.id, isSystemNpc: false, scaleAsk: { not: null } }, data: { scaleAsk: null, scaleAskWhy: null, scaleAskAt: null } });
  if (count === 0) throw new ApiError(409, "There is nothing to take back. Somebody has decided already.");
  queueChanged();
  return { status: "WITHDRAWN" as const };
}

/** How they treat somebody smaller is who they are, and makes nobody stronger. Nobody has to be asked. */
export async function setRestraint(viewer: Viewer, id: string, restraint: Restraint) {
  await db.$transaction(async (tx) => {
    const c = await hold(tx, id);
    if (c.droppedAt || (c.userId !== viewer.id && !(c.isSystemNpc && isMod(viewer)))) throw gone();
    const sheet = c.reviewedSheet as Sheet | null;
    await tx.character.update({ where: { id }, data: { restraint, ...(sheet && { reviewedSheet: { ...sheet, restraint } }) } });
  });
  return { restraint };
}

/** One yes or no, by anybody of the staff but the player. */
export async function decideScale(viewer: Viewer, id: string, input: { action: "GRANT" | "DENY"; scale?: number | null; asked: number; reason: string | null }) {
  if (!isMod(viewer)) throw new ApiError(403, "Only moderators can do that.");
  const { c, to } = await db.$transaction(async (tx) => {
    const c = await hold(tx, id);
    if (c.scaleAsk === null || c.scaleAsk !== input.asked) throw new ApiError(409, "Somebody got to this one first. Reload to see where it stands.");
    if (c.userId === viewer.id && viewer.role !== "ADMIN") throw new ApiError(403, "This one is yours, so somebody else has to decide.");
    const to = input.action === "GRANT" ? (input.scale ?? c.scaleAsk) : c.scale;
    if (beyondPlayers(to) && viewer.role !== "ADMIN") throw new ApiError(403, "Only an admin can give Cosmic and Abstract.");
    if (input.action === "GRANT") await saveScale(tx, id, to, "STAFF");
    else await tx.character.update({ where: { id }, data: { scaleAsk: null, scaleAskWhy: null, scaleAskAt: null } });
    return { c, to };
  });
  const name = calledBy(c);
  const asked = scaleName(input.asked);
  const granted = input.action === "GRANT";
  const action = await audit(viewer.id, { targetType: "CHARACTER", targetId: id, action: granted ? "GRANT_SCALE" : "DENY_SCALE", comment: `${granted ? `From ${scaleName(c.scale)} to ${scaleName(to)}` : asked}${input.reason ? `. ${input.reason}` : ""}` });
  const coins = await payReview(viewer.id, action.id, { ownerId: c.userId, again: true });
  await notify(c.userId, {
    type: "MODERATION",
    title: granted ? `${name} is ${scaleName(to)} now` : `${name} stays ${scaleName(c.scale)}`,
    body: granted && to !== input.asked ? `You asked for ${asked}, and this is what a moderator made of it.${input.reason ? ` ${input.reason}` : ""}` : (input.reason ?? "That is what you asked for."),
    href: `/characters/${id}`,
  });
  queueChanged();
  return { scale: to, coins };
}

/** Requests that wait for a moderator, the oldest first. */
export async function scaleQueue() {
  const rows = await db.character.findMany({
    where: { scaleAsk: { not: null }, droppedAt: null },
    orderBy: { scaleAskAt: "asc" },
    take: 50,
    select: { id: true, name: true, alias: true, kind: true, isNpc: true, portraitUrl: true, backstory: true, userId: true, restraint: true, weaknesses: true, scaleAsk: true, scaleAskWhy: true, scaleAskAt: true, user: { select: { username: true } }, stats: { select: { scale: true, total: true, rank: true } } },
  });
  return rows.flatMap((c) => (c.stats ? [{ ...c, stats: c.stats, scaleAsk: c.scaleAsk!, scaleAskAt: c.scaleAskAt ?? new Date(0), usual: suggestion(c) }] : []));
}
export type ScaleRequest = Awaited<ReturnType<typeof scaleQueue>>[number];

/**
 * Everybody who was there before scales were gets one from the built-in list, once. Whoever is not on it stays at Street,
 * where everybody fights everybody the way they always did. Cosmic is only for those who stand outside the ranking already.
 */
export async function fillScales() {
  const rows = await db.character.findMany({ where: { scaleBy: null, stats: { isNot: null } }, take: 2000, select: { id: true, name: true, alias: true, kind: true, isNpc: true, isSystemNpc: true, unranked: true, approved: true, droppedAt: true, userId: true, restraint: true, stats: { select: { scale: true } } } });
  const news = new Map<string, { id: string; line: string }[]>();
  for (const c of rows) {
    const usual = usualScale({ name: c.name, alias: c.alias, original: c.kind === "ORIGINAL" && !c.isNpc });
    const scale = usual ? (c.unranked ? usual.scale : Math.min(MOST, usual.scale)) : (c.stats?.scale ?? PLAIN_SCALE);
    const restraint = isRestraint(c.restraint) ? undefined : usual?.restraint;
    const done = await db.$transaction(async (tx) => {
      const { count } = await tx.character.updateMany({ where: { id: c.id, scaleBy: null }, data: { scaleBy: "LIST" } });
      if (count > 0) await saveScale(tx, c.id, scale, "LIST", restraint);
      return count > 0;
    });
    if (done && c.approved && !c.droppedAt && !c.isSystemNpc) news.set(c.userId, [...(news.get(c.userId) ?? []), { id: c.id, line: `${calledBy(c)}: ${scaleName(scale)}` }]);
  }
  for (const [userId, list] of news)
    await notify(userId, { type: "MODERATION", title: list.length === 1 ? `${list[0].line.split(": ")[0]} has a scale now` : "Your characters have a scale now", body: `${list.slice(0, 4).map((x) => x.line).join(". ")}${list.length > 4 ? `, and ${list.length - 4} more` : ""}. It says how big they are next to everybody else. If it does not fit, you can change it on their page.`, href: `/characters/${list[0].id}` });
  return rows.length;
}
