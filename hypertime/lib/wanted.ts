import type { z } from "zod";
import { ApiError } from "./api";
import { db } from "./db";
import { audit } from "./moderation";
import { nameKey } from "./names";
import { notify } from "./notify";
import { takeToken } from "./rate-limit";
import { isMod, type Viewer } from "./roles";
import { RULES } from "./rules";
import type { wantedSchema } from "./schemas";
import type { Sheet } from "./sheet-diff";
import { wakeSkeets } from "./skeets/handle";

/** Characters people hope somebody will play. */

const HOUR = 60 * 60_000;

/** Everyone who is wanted, each with the notes of the people who want them. The most wanted come first. */
export async function wantedList() {
  const rows = await db.wantedCharacter.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, key: true, note: true, createdAt: true, user: { select: { id: true, username: true } } } });
  const groups = new Map<string, { key: string; name: string; wishes: typeof rows }>();
  for (const wish of rows) {
    const group = groups.get(wish.key);
    if (group) group.wishes.push(wish);
    else groups.set(wish.key, { key: wish.key, name: wish.name, wishes: [wish] });
  }
  const newest = (g: { wishes: typeof rows }) => g.wishes.at(-1)!.createdAt.getTime();
  return [...groups.values()].sort((a, b) => b.wishes.length - a.wishes.length || newest(b) - newest(a));
}
export type Wanted = Awaited<ReturnType<typeof wantedList>>[number];

/** The player who already has this canon character, if anyone does. */
async function playerOf(key: string) {
  const claimed = await db.character.findMany({ where: { kind: "CANON", claimedAs: { not: null } }, select: { claimedAs: true, reviewedSheet: true, user: { select: { username: true } } } });
  // The names a moderator read. An edit made since may still be unread.
  return claimed.find((c) => {
    const sheet = c.reviewedSheet as Sheet | null;
    return [c.claimedAs, sheet?.name, sheet?.alias].some((name) => name && nameKey(name) === key);
  })?.user.username;
}

/** Puts somebody on the list. Asking for the same one again rewrites the note and starts the two months over. */
export async function addWanted(viewer: Viewer, { name, note }: z.output<typeof wantedSchema>) {
  const key = nameKey(name);
  if (!key) throw new ApiError(422, "Write the character’s name.", { name: "Write the character’s name." });
  const player = await playerOf(key);
  if (player) throw new ApiError(409, `${name} is already played by ${player}. If you mean somebody else with that name, write who, such as “Wally West”.`);
  if (!takeToken(`wanted:${viewer.id}`, 15, HOUR)) throw new ApiError(429, "That is a lot of wishes at once. Try again in an hour.");
  await db.$transaction(async (tx) => {
    // One at a time per player, so two tabs cannot both add the last one.
    await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${viewer.id}::uuid FOR UPDATE`;
    const others = await tx.wantedCharacter.count({ where: { userId: viewer.id, key: { not: key } } });
    if (others >= RULES.wantedMax) throw new ApiError(409, `You already have ${RULES.wantedMax} characters on the list. Take one off first.`);
    const data = { name, note: note || null, createdAt: new Date() };
    await tx.wantedCharacter.upsert({ where: { userId_key: { userId: viewer.id, key } }, create: { userId: viewer.id, key, ...data }, update: data });
  });
  wakeSkeets();
}

/** Takes a wish off the list. A moderator can do that to anyone's, and then its owner is told. */
export async function removeWanted(viewer: Viewer, id: string) {
  const wish = await db.wantedCharacter.findUnique({ where: { id } });
  if (!wish || (wish.userId !== viewer.id && !isMod(viewer))) throw new ApiError(404, "That one is no longer on the list.");
  const { count } = await db.wantedCharacter.deleteMany({ where: { id } });
  if (count > 0 && wish.userId !== viewer.id) {
    await audit(viewer.id, { targetType: "USER", targetId: wish.userId, action: "REMOVE_WANTED", comment: [wish.name, wish.note].filter(Boolean).join(": ") });
    await notify(wish.userId, { type: "MODERATION", title: `A moderator took ${wish.name} off the wanted list`, href: "/wanted" });
  }
  wakeSkeets();
  return { name: wish.name };
}

/** Somebody wanted was approved. Whoever asked for them hears about it, and they come off the list. */
export async function wantedPlayed(character: { id: string; userId: string; kind: string; name: string; alias: string | null }) {
  if (character.kind !== "CANON") return;
  const keys = [character.name, character.alias].flatMap((name) => (name && nameKey(name)) || []);
  const wishes = await db.wantedCharacter.findMany({ where: { key: { in: keys } } });
  if (wishes.length === 0) return;
  const player = await db.user.findUniqueOrThrow({ where: { id: character.userId }, select: { username: true } });
  for (const wish of wishes) {
    const { count } = await db.wantedCharacter.deleteMany({ where: { id: wish.id } });
    if (count === 0 || wish.userId === character.userId) continue;
    await notify(wish.userId, { type: "WANTED", title: `Somebody is playing ${wish.name}`, body: `You had them on your wanted list. Say hello to ${player.username}, and maybe plan a scene.`, href: `/characters/${character.id}` });
  }
}
