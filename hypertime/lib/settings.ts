import { z } from "zod";

export const settingsSchema = z.object({
  theme: z.enum(["dark", "light"]).default("dark"),
  musicAutoplay: z.boolean().default(true),
  notifications: z
    .object({ modApproval: z.boolean().default(true), mentions: z.boolean().default(true) })
    .default({ modApproval: true, mentions: true }),
  animationLevel: z.enum(["full", "reduced"]).default("full"),
});

export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

/** Stored settings are plain JSON, so read them through the schema and fall back to defaults. */
export function readSettings(value: unknown): Settings {
  const parsed = settingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}
