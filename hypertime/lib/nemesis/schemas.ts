import { z } from "zod";
import { effortSchema } from "../scale/schemas";
import { ATTRIBUTE_KEYS } from "../attributes";
import { DAMAGE_KEYS, EXTRA_KEYS } from "../powers";
import { ARENA_STATUSES } from "./arena";
import { BOSS, SPOT_STATUSES, TIER_KEYS, type ThreatFile } from "./file";

/** What the server accepts for boss fights. */
export const HOURS = [1, 6, 12, 24, 48, 72] as const;
export const JOINS = ["OPEN", "APPROVAL", "INVITE"] as const;

export const designateSchema = z.object({ characterId: z.uuid(), replaceCurrent: z.boolean().optional() });
export const joinSchema = z.object({ characterId: z.uuid() });
export const seatSchema = z.discriminatedUnion("action", [z.object({ action: z.literal("invite"), characterId: z.uuid() }), z.object({ action: z.enum(["accept", "remove"]), seatId: z.uuid() })]);

const on = z.uuid();
const heroAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("strike") }),
  z.object({ type: z.literal("prepare") }),
  z.object({ type: z.literal("ability"), abilityId: z.uuid(), on: z.array(on).max(2).optional() }),
  z.object({ type: z.literal("defend") }),
  z.object({ type: z.literal("item"), itemId: z.uuid(), on: on.nullish() }),
  z.object({ type: z.literal("work"), goal: z.number().int().min(0).max(5) }),
  z.object({ type: z.literal("cover"), on }),
  z.object({ type: z.literal("help"), on }),
  z.object({ type: z.literal("answer"), text: z.string().trim().min(1, "Write your answer.").max(100) }),
  z.object({ type: z.literal("leave") }),
]);
const answer = [z.object({ type: z.literal("strike"), on }), z.object({ type: z.literal("ability"), abilityId: z.uuid(), on })] as const;
const seen = { /** The round and side the player was looking at. */ round: z.number().int().min(1), side: z.enum(["HEROES", "NEMESIS"]), narration: z.string().trim().max(20_000).default("") };
export const actSchema = z.discriminatedUnion("as", [
  z.object({ as: z.literal("hero"), characterId: z.uuid(), action: heroAction, how: effortSchema, ...seen }),
  z.object({ as: z.literal("nemesis"), action: z.discriminatedUnion("type", [...answer, z.object({ type: z.literal("defend") }), z.object({ type: z.literal("telegraph") }), z.object({ type: z.literal("release") })]), how: effortSchema, ...seen }),
  z.object({ as: z.literal("legendary"), action: z.discriminatedUnion("type", [...answer]), how: effortSchema, ...seen }),
  z.object({ as: z.literal("phase"), ...seen }),
  z.object({ as: z.literal("retreat"), ...seen }),
]);
export type ActInput = z.output<typeof actSchema>;

const count = z.number().int();
export const arenaSchema = z.object({
  name: z.string().trim().min(3, "Give it a name.").max(40, "Keep the name under 40 characters."),
  about: z.string().trim().min(10, "Say what it is like there.").max(240, "Keep it under 240 characters."),
  hidden: z.boolean().default(false),
  effects: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("type"), type: z.enum(DAMAGE_KEYS), by: count.min(-75).max(75) }),
        z.object({ kind: z.literal("ban"), extra: z.enum(EXTRA_KEYS) }),
        z.object({ kind: z.literal("status"), status: z.enum(ARENA_STATUSES), every: count.min(2).max(10) }),
        z.object({ kind: z.literal("tick"), share: count.min(1).max(10), from: count.min(1).max(20) }),
        z.object({ kind: z.literal("mend"), share: count.min(1).max(5) }),
        z.object({ kind: z.literal("barren") }),
        z.object({ kind: z.literal("mirrors") }),
        z.object({ kind: z.literal("cover"), by: count.min(5).max(50) }),
      ]),
    )
    .min(1, "An arena has to do something.")
    .max(3, "Three effects are enough for one place."),
});

// ---- The threat file

const text = (least: number, most: number, what: string) => z.string().trim().min(least, least === 1 ? `Write ${what}.` : `${what[0].toUpperCase()}${what.slice(1)} needs at least ${least} characters.`).max(most, `Keep ${what} under ${most} characters.`);
const attribute = z.enum(ATTRIBUTE_KEYS);
const round = z.number().int().min(2).max(BOSS.lastRound);
const when = z.discriminatedUnion("on", [z.object({ on: z.literal("hp"), at: z.number().int().min(10).max(90) }), z.object({ on: z.literal("round"), at: round }), z.object({ on: z.literal("goals"), at: z.number().int().min(1).max(BOSS.goals) }), z.object({ on: z.literal("landed"), ability: z.string().trim().min(1, "Choose an attack.").max(80) })]);

/** The shape of a file. Whether it fits its tier and its character is up to fileProblems(). */
export const threatFileSchema = z.object({
  tier: z.enum(TIER_KEYS, "A Nemesis is Elite or Boss."),
  intro: text(20, 1200, "the opening words"),
  defeat: text(10, 1200, "the last words"),
  arena: z.string().max(60).nullable(),
  phases: z.array(z.object({ name: text(2, 40, "the name of the phase"), words: z.string().trim().max(600, "Keep it under 600 characters."), when: when.nullable(), shift: z.object({ from: attribute, to: attribute, points: z.number().int().min(1).max(999) }).nullable(), moves: z.array(z.string().max(80)).max(10).nullable() })).min(1),
  telegraph: z.string().max(80).nullable(),
  legendary: z.array(z.string().max(80)).max(10),
  weakPoints: z.array(z.object({ name: text(2, 40, "the name of the weak point"), type: z.enum(DAMAGE_KEYS), leaves: z.enum(SPOT_STATUSES).nullable(), phase: z.number().int().min(1).max(3) })).max(10),
  goals: z.array(z.object({ name: text(3, 60, "the objective"), attribute, size: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) })).max(10),
  ways: z.array(z.discriminatedUnion("how", [z.object({ how: z.literal("goals") }), z.object({ how: z.literal("holdout"), round }), z.object({ how: z.literal("spot"), hits: z.union([z.literal(4), z.literal(5), z.literal(6)]) }), z.object({ how: z.literal("riddle"), question: text(10, 400, "the riddle"), answer: text(2, 300, "the answer"), clues: z.array(z.string().trim().max(200)).max(BOSS.clues) })])).max(10),
  rage: round.nullable(),
}) satisfies z.ZodType<ThreatFile>;
