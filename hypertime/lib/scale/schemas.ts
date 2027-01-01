import { z } from "zod";
import { isScale, LEVERAGE_KEYS, RESTRAINT_KEYS, SCALE } from "./rules";

export const scaleField = z.number("Choose a scale.").int().refine(isScale, "Choose a scale.");
export const restraintField = z.enum(RESTRAINT_KEYS, "Choose one of these.");

/** What a player adds to a move. What it is worth is up to the rules. */
export const effortSchema = z.object({ leverage: z.enum(LEVERAGE_KEYS).nullish(), spotlight: z.boolean().optional(), hold: z.boolean().nullish() }).optional();

const reason = z.string().trim().max(500, "Keep it under 500 characters.").transform((v) => v || null).nullish().transform((v) => v ?? null);

/** What a player can do about the scale of somebody of theirs. */
export const myScaleSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ask"), scale: scaleField, why: z.string().trim().max(600, "Keep it under 600 characters.").default("") }),
  z.object({ action: z.literal("withdraw") }),
  z.object({ action: z.literal("restraint"), restraint: restraintField }),
]);
export const setScaleSchema = z.object({ scale: scaleField, restraint: restraintField.nullish(), reason });
export const decideScaleSchema = z.object({ action: z.enum(["GRANT", "DENY"]), /** When the moderator thinks it should be something else. */ scale: scaleField.nullish(), /** What they were asking for when the moderator looked. */ asked: scaleField, reason }).refine((v) => v.action !== "DENY" || v.reason, { path: ["reason"], message: "Tell them why." });

export const shiftSchema = z
  .object({ characterId: z.uuid(), shift: z.number().int().refine((n) => n === 0 || (SCALE.shifts as readonly number[]).includes(n), "Choose one of these."), note: z.string().trim().max(60, "Keep it under 60 characters.").default("") })
  .refine((v) => v.shift === 0 || v.note.length >= 3, { path: ["note"], message: "Say what it is, in a few words." });
