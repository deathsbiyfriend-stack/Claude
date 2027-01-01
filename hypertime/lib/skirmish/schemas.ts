import { z } from "zod";
import { effortSchema } from "../scale/schemas";
import { HOURS, LIMITS, SIDE_NAMES, SKIRMISH } from "./rules";

/** What the server accepts for skirmishes. */
export const JOINS = ["OPEN", "INVITE"] as const;
const side = z.enum(["A", "B"], "Choose a side.");
const on = z.uuid();

const name = (key: keyof typeof SIDE_NAMES) => z.string().trim().max(32, "Keep the name under 32 characters.").transform((v) => v || SIDE_NAMES[key]);
const room = z.number().int().min(1, "At least one place on each side.").max(SKIRMISH.most, `${SKIRMISH.most} at most. For a bigger fight, open a boss fight.`);
const settings = {
  nameA: name("A"),
  nameB: name("B"),
  roomA: room,
  roomB: room,
  join: z.enum(JOINS, "Say who may join."),
  allReady: z.boolean().default(false),
  hours: z
    .number()
    .nullable()
    .refine((h) => h === null || (HOURS as readonly number[]).includes(h), "Choose how long everybody has."),
  limit: z
    .number()
    .nullable()
    .refine((n) => n === null || (LIMITS as readonly number[]).includes(n), "Choose how many rounds it may take."),
  friendlyFire: z.boolean().default(false),
};
const twoNames = { check: (v: { nameA: string; nameB: string }) => v.nameA.toLowerCase() !== v.nameB.toLowerCase(), say: { message: "The two sides need different names.", path: ["nameB"] } };
export const settingsSchema = z.object(settings).refine(twoNames.check, twoNames.say);
export type SkirmishSettings = z.output<typeof settingsSchema>;

/** What a new one says about itself. Where it happens is next to this: see skirmishSchema in lib/schemas.ts. */
export const openFields = {
  ...settings,
  characterId: z.uuid("Choose who you bring."),
  /** NPCs of their own who come along on the same side. */
  npcs: z.array(z.uuid()).max(SKIRMISH.most - 1).default([]),
  invites: z.array(z.object({ characterId: z.uuid(), side })).max(SKIRMISH.invites, `${SKIRMISH.invites} invitations are enough to begin with.`).default([]),
  rematchOf: z.uuid().nullish(),
};
export { twoNames };

export const joinSchema = z.object({ characterId: z.uuid(), side });
export const seatSchema = z.discriminatedUnion("action", [z.object({ action: z.literal("invite"), characterId: z.uuid(), side }), z.object({ action: z.literal("remove"), seatId: z.uuid() })]);
/** Without a seat, all of theirs. */
export const leaveSchema = z.object({ seatId: z.uuid().nullish() });
export const readySchema = z.discriminatedUnion("action", [z.object({ action: z.literal("ready"), on: z.boolean() }), z.object({ action: z.literal("ask") })]);

export const actSchema = z.object({
  characterId: z.uuid(),
  action: z.discriminatedUnion("type", [
    z.object({ type: z.literal("strike"), on }),
    z.object({ type: z.literal("ability"), abilityId: z.uuid(), on: z.array(on).max(2).optional() }),
    z.object({ type: z.literal("defend") }),
    z.object({ type: z.literal("prepare") }),
    z.object({ type: z.literal("cover"), on }),
    z.object({ type: z.literal("item"), itemId: z.uuid(), on: on.nullish() }),
    z.object({ type: z.literal("yield") }),
  ]),
  /** The round and side the player was looking at. */
  round: z.number().int().min(1),
  side,
  how: effortSchema,
  narration: z.string().trim().max(20_000).default(""),
});
export type ActInput = z.output<typeof actSchema>;
