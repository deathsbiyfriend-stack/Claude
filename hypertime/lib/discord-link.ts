import { createHash, randomInt } from "node:crypto";
import { ApiError } from "./api";
import { settleBoosters } from "./boosters/settle";
import { db, type Tx } from "./db";
import { takeToken } from "./rate-limit";
import type { Viewer } from "./roles";
import { sessionAccount, toViewer } from "./session-account";
import { wakeSkeets } from "./skeets/handle";

/** Connects a Discord account to a forum account. The bot gives out a code, and only the signed-in player can use it up. */

export const CODE_MINUTES = 10;
export const ALERTS = ["MAIN", "ALL", "OFF"] as const;
export type Alerts = (typeof ALERTS)[number];

// Nothing here can be mistaken for anything else: no O or 0, no I, L or 1.
const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
const tidy = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
const digest = (code: string) => createHash("sha256").update(tidy(code)).digest("hex");

export async function makeCode(discordId: string, name: string) {
  const letters = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  const row = { codeHash: digest(letters), name, expiresAt: new Date(Date.now() + CODE_MINUTES * 60_000) };
  await db.discordCode.upsert({ where: { discordId }, create: { discordId, ...row }, update: row });
  return `${letters.slice(0, 4)}-${letters.slice(4)}`;
}

const expired = () => new ApiError(410, "That code has expired or was already used. Run /link again for a new one.", { code: "This code does not work." });

/** Too many tries would let somebody guess their way into a code meant for another player. */
function guess(viewerId: string) {
  if (!takeToken(`discord-code:${viewerId}`, 15, 10 * 60_000)) throw new ApiError(429, "That is a lot of codes. Wait ten minutes, then run /link again.");
}

/** Whose code this is, so the player can see which Discord account they are about to connect. */
export async function readCode(viewer: Pick<Viewer, "id">, code: string) {
  guess(viewer.id);
  const row = await db.discordCode.findUnique({ where: { codeHash: digest(code) } });
  if (!row || row.expiresAt < new Date()) throw expired();
  return { name: row.name };
}

export async function connect(viewer: Pick<Viewer, "id">, code: string) {
  guess(viewer.id);
  const name = await db.$transaction(async (tx) => {
    const row = await tx.discordCode.findUnique({ where: { codeHash: digest(code) } });
    // Deleted as it is read, so one code cannot connect two accounts.
    if (!row || row.expiresAt < new Date() || (await tx.discordCode.deleteMany({ where: { codeHash: row.codeHash } })).count === 0) throw expired();
    const taken = await tx.discordLink.findUnique({ where: { discordId: row.discordId } });
    if (taken && taken.userId !== viewer.id) throw new ApiError(409, "That Discord account is already connected to another player. Run /unlink there first.");
    const { sessionVersion } = await tx.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { sessionVersion: true } });
    const old = await tx.discordLink.findUnique({ where: { userId: viewer.id } });
    if (old && old.discordId !== row.discordId) await takeBackRoles(tx, old);
    const link = { discordId: row.discordId, name: row.name, version: sessionVersion };
    await tx.discordLink.upsert({
      where: { userId: viewer.id },
      create: { userId: viewer.id, ...link },
      update: { ...link, ...(old?.discordId !== row.discordId && { given: [], createdAt: new Date() }) },
    });
    const hello = { key: `hello:${row.discordId}`, open: true };
    await tx.discordPost.upsert({ where: { key: hello.key }, create: hello, update: hello });
    return row.name;
  });
  await settle();
  return { name };
}

/** Somebody who boosts gets their perks the moment they connect, and loses them the same way anybody does after they disconnect. */
async function settle() {
  await settleBoosters().catch((error) => console.error("Could not settle the boosters:", error));
  wakeSkeets();
}

/** Leaves a note for the bot, which is the one who can take the roles back. */
async function takeBackRoles(tx: Tx, link: { discordId: string; given: unknown }) {
  if (!Array.isArray(link.given) || link.given.length === 0) return;
  const state = { roles: link.given };
  await tx.discordPost.upsert({ where: { key: `strip:${link.discordId}` }, create: { key: `strip:${link.discordId}`, state }, update: { state, open: true } });
}

export async function disconnect(userId: string) {
  const gone = await db.$transaction(async (tx) => {
    const link = await tx.discordLink.findUnique({ where: { userId } });
    if (!link || (await tx.discordLink.deleteMany({ where: { userId } })).count === 0) return false;
    await takeBackRoles(tx, link);
    return true;
  });
  if (gone) await settle();
  return gone;
}

/** For the settings page. A connection made before the password changed no longer counts, so it reads as none. */
export async function linkOf(userId: string) {
  const link = await db.discordLink.findUnique({ where: { userId }, include: { user: { select: { sessionVersion: true } } } });
  return link && link.version === link.user.sessionVersion ? { name: link.name, alerts: link.alerts as Alerts } : null;
}

export const setAlerts = (userId: string, alerts: Alerts) => db.discordLink.updateMany({ where: { userId }, data: { alerts } });

/** The forum account behind a Discord account, checked again every time: never banned, and never past a changed password. */
export async function viewerFrom(discordId: string): Promise<Viewer | "unlinked" | "stale" | "banned"> {
  const link = await db.discordLink.findUnique({ where: { discordId }, include: { user: { select: { sessionVersion: true } } } });
  if (!link) return "unlinked";
  if (link.version !== link.user.sessionVersion) return "stale";
  const user = await sessionAccount(link.userId, link.version);
  return user ? toViewer(user) : "banned";
}
