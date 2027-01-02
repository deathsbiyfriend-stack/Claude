import { z } from "zod";
import { SKIN_KEYS } from "./atlas/skins";

const theme = z.enum(["dark", "light"]);
const animationLevel = z.enum(["full", "reduced"]);
export const MAX_COLORS = 12;
/** Text colours this player keeps for their posts, newest first. */
const colors = z.array(z.string().regex(/^#[0-9a-f]{6}$/)).max(MAX_COLORS, `You can keep ${MAX_COLORS} colours. Remove one first.`);

export const settingsSchema = z.object({
  theme: theme.default("dark"),
  musicAutoplay: z.boolean().default(true),
  notifications: z
    .object({ modApproval: z.boolean().default(true), mentions: z.boolean().default(true), /** Told once when it becomes the turn of one of their characters. */ turns: z.boolean().default(true) })
    .default({ modApproval: true, mentions: true, turns: true }),
  animationLevel: animationLevel.default("full"),
  colors: colors.default([]),
  /** Every post in the forum's own colours and fonts, whatever its writer chose. */
  plainPosts: z.boolean().default(false),
  /** How the Atlas is drawn for them. */
  mapSkin: z.enum(SKIN_KEYS).default("modern").catch("modern"),
});

/** A change to some of them. Without the defaults above, which would put back every setting left out. */
export const settingsPatchSchema = z
  .object({ theme, musicAutoplay: z.boolean(), notifications: z.object({ modApproval: z.boolean(), mentions: z.boolean(), turns: z.boolean().default(true) }), animationLevel, colors, plainPosts: z.boolean(), mapSkin: z.enum(SKIN_KEYS) })
  .partial();

export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

/** Stored settings are plain JSON, so read them through the schema and fall back to defaults. */
export function readSettings(value: unknown): Settings {
  const parsed = settingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}
