import { z } from "zod";
import { ApiError, readBody, route } from "@/lib/api";
import { db } from "@/lib/db";
import { wakeSkeets } from "@/lib/skeets/handle";
import { requireAdmin } from "@/lib/viewer";

const snowflake = z.string().regex(/^\d{17,20}$/, "That is not a Discord id.");
const input = z.object({
  guildId: snowflake,
  key: z.string().regex(/^(cat:factions|channel:role_picker|(role|channel):faction:[a-z0-9-]{1,80})$/, "Skeets does not keep anything by that name."),
  discordId: snowflake,
});

/** Tells Skeets which role or channel is which when its name gives nothing away. On Discord, /faction setup does the same. */
export const PATCH = route(async (req) => {
  const viewer = await requireAdmin();
  const { guildId, key, discordId } = await readBody(req, input);
  const slug = key.match(/^(?:role|channel):faction:(.+)$/)?.[1];
  if (slug && !(await db.faction.findUnique({ where: { slug } }))) throw new ApiError(404, "There is no team at that address.");
  const kind = key.startsWith("role:") ? "ROLE" : key.startsWith("cat:") ? "CATEGORY" : "CHANNEL";
  const what = { kind, discordId, lastCheckedAt: new Date() };
  const config = await db.$transaction(async (tx) => {
    const saved = await tx.discordConfig.upsert({ where: { guildId_key: { guildId, key } }, create: { guildId, key, ...what }, update: what });
    await tx.moderationAction.create({ data: { moderatorId: viewer.id, targetType: "DISCORD_CONFIG", targetId: saved.id, action: "DISCORD_CONFIG_SET", comment: `${key} is now ${discordId}` } });
    return saved;
  });
  wakeSkeets();
  return { ok: true, config };
});
