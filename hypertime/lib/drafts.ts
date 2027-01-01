import { z } from "zod";
import { Prisma } from "../generated/prisma/client";
import { ApiError } from "./api";
import { db } from "./db";

/** Long enough for the longest post, with room for somebody who is still cutting it down. */
const MOST = 80_000;
const MOST_DRAFTS = 200;

export const draftKey = z.string().regex(/^(new-thread|new-event|new-fight|new-skirmish|character|npc|(thread|fight|edit|threat):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/, "There is no such draft.");
/** The form that wrote it reads it again, so all that matters here is that it is a plain object of a fair size. */
export const draftSchema = z.object({ key: draftKey, data: z.record(z.string().max(40), z.json()).nullable(), base: z.iso.datetime().nullable().default(null) }).refine((d) => JSON.stringify(d.data).length <= MOST, "This is too long to keep on your account.");

export const loadDraft = (userId: string, key: string) => db.draft.findUnique({ where: { userId_key: { userId, key } }, select: { data: true, savedAt: true } });

/**
 * Keeps one piece of unfinished writing, or with no data notes that it is finished with. `base` is the version this
 * device last saw. If another device has saved a different one since, nothing is written and that one comes back instead.
 */
export async function keepDraft(userId: string, key: string, data: Record<string, unknown> | null, base: string | null) {
  const known = await loadDraft(userId, key);
  if (known && (known.data || base) && known.savedAt.toISOString() !== base) return { clash: known };
  const where = { userId_key: { userId, key } };
  if (!known) {
    if (!data) return { savedAt: new Date() };
    if ((await db.draft.count({ where: { userId } })) >= MOST_DRAFTS) {
      // The one they have not touched for longest makes room.
      const oldest = await db.draft.findFirst({ where: { userId }, orderBy: { savedAt: "asc" }, select: { key: true } });
      if (oldest) await db.draft.deleteMany({ where: { userId, key: oldest.key } });
    }
  }
  const row = { data: data ? (data as Prisma.InputJsonObject) : Prisma.DbNull, savedAt: new Date() };
  return db.draft.upsert({ where, create: { userId, key, ...row }, update: row, select: { savedAt: true } });
}

/** The writing was sent. Every device lets go of its copy the next time it looks. */
export const finishDraft = (userId: string, key: string) => db.draft.updateMany({ where: { userId, key }, data: { data: Prisma.DbNull, savedAt: new Date() } });

export function readKey(value: string | null) {
  const key = draftKey.safeParse(value);
  if (!key.success) throw new ApiError(404, "There is no such draft.");
  return key.data;
}
