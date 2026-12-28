import { z } from "zod";
import type { Prisma } from "../../generated/prisma/client";
import { db, type Tx } from "../db";

/** What an admin decides, in the Phone tab of the admin page. One note in the table for settings of this kind. */
export type PhoneSwitches = {
  /** Moderators read posts, comments and statuses on Pulse before anybody else sees them. Off, as with posts on the forum. */
  readFirst: boolean;
  /** The news desks report fights, threads, Fixed Points and new faces by themselves. */
  newsroom: boolean;
};
const KEY = "phone-switches";
export const readPhoneSwitches = async (tx: Tx | typeof db = db): Promise<PhoneSwitches> => ({ readFirst: false, newsroom: true, ...((await tx.discordState.findUnique({ where: { key: KEY } }))?.value as Partial<PhoneSwitches> | undefined) });
export async function savePhoneSwitches(patch: Partial<PhoneSwitches>) {
  const value = { ...(await readPhoneSwitches()), ...patch } as unknown as Prisma.InputJsonObject;
  await db.discordState.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
}

/** What the person holding one phone has chosen for it. */
export const phoneSettings = z.object({
  /** Likes, comments, follows and mentions. */
  notifications: z.boolean().default(true),
  /** A sound for a new message while the phone is open. */
  sounds: z.boolean().default(true),
  /** The bell on the forum, and Skeets, say when a message arrives while the phone is closed. */
  forum: z.boolean().default(true),
});
export type PhoneSettings = z.output<typeof phoneSettings>;
export const readPhoneSettings = (value: unknown): PhoneSettings => phoneSettings.parse(value && typeof value === "object" ? value : {});

/** Everything on the phone that waits for a moderator. */
export async function phoneWaiting() {
  const pending = { where: { moderationStatus: "PENDING" as const } };
  const counts = await Promise.all([db.pulsePost.count(pending), db.pulseComment.count(pending), db.pulseStatus.count({ where: { ...pending.where, expiresAt: { gt: new Date() } } }), db.phoneReport.count({ where: { closedAt: null } })]);
  return counts.reduce((a, b) => a + b, 0);
}
