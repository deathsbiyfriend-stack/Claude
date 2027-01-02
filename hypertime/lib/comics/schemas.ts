import { z } from "zod";
import { coverSchema, TEMPLATE_KEYS } from "./cover-design";
import { FINISH_KEYS } from "./finishes";
import { dressSchema, GRID_KEYS, PART_KEYS, PARTS, SHAPE_KEYS } from "./interior";
import { COMICS, GENRES, RATINGS, ROLE_KEYS, RUN_TYPES, VARIANTS } from "./kinds";

/** What the server accepts for comics. */
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const need = (min: number, max: number, what: string) => z.string().trim().min(min, min === 1 ? `${what} is missing.` : `${what} needs at least ${min} characters.`).max(max, `${what} can be at most ${max} characters.`);
const may = (max: number, what: string) => z.string().trim().max(max, `${what} can be at most ${max} characters.`).nullish().transform((v) => v || null);
/** A choice that can be left open. Forms send "" for that. */
const link = z.union([z.uuid(), z.literal("")]).nullish().transform((v) => v || null);

export const runSchema = z.object({
  title: need(2, 80, "The title"),
  subtitle: may(120, "The subtitle"),
  series: may(60, "The series"),
  type: z.enum(keys(RUN_TYPES)),
  codeRating: z.enum(keys(RATINGS)),
  blurb: need(10, 1500, "The blurb"),
  faction: may(60, "The team"),
  genres: z.array(z.enum(GENRES)).max(5, "Pick at most five.").default([]),
  crossovers: z.array(z.uuid()).max(8, "Eight crossovers at most.").default([]),
  subImprintId: link,
  /** Where most of it happens, on the Atlas. */
  locationRegionId: link,
});
export const newRunSchema = runSchema.extend({
  preset: z.string().max(40).optional(),
  template: z.enum(TEMPLATE_KEYS).optional(),
  threads: z.array(z.uuid()).max(30, "Add the first thirty now, and the rest afterwards.").default([]),
});
export type NewRun = z.output<typeof newRunSchema>;
export const runPatchSchema = runSchema.partial().extend({
  coverId: z.uuid().nullable().optional(),
  status: z.enum(["ONGOING", "COMPLETED", "HIATUS", "CANCELLED"]).optional(),
  bible: z.object({ premise: z.string().trim().max(3000), cast: z.string().trim().max(3000), plans: z.string().trim().max(3000) }).optional(),
});
export type Bible = NonNullable<z.output<typeof runPatchSchema>["bible"]>;

export const issueSchema = z.object({
  threadId: z.uuid(),
  issueNumber: z.number().int("Use a whole number.").min(0, "Numbers start at 0.").max(9999, "That is a lot of issues.").optional(),
  title: may(80, "The title"),
  nextIssueTeaser: may(400, "The teaser"),
  coverId: link,
});
export const issuePatchSchema = z.object({
  issueNumber: z.number().int("Use a whole number.").min(0, "Numbers start at 0.").max(9999, "That is a lot of issues.").optional(),
  title: may(80, "The title").optional(),
  nextIssueTeaser: may(400, "The teaser").optional(),
  coverId: z.uuid().nullable().optional(),
  panelGrid: z.enum(GRID_KEYS).nullable().optional(),
  pageShape: z.enum(SHAPE_KEYS).nullable().optional(),
  leaveOut: z.array(z.uuid()).max(500).optional(),
});
export const orderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(500) });

export const creditSchema = z
  .object({ role: z.enum(ROLE_KEYS, "Choose what they did."), username: may(40, "The name"), name: may(60, "The name") })
  .refine((c) => c.username || c.name, { message: "Say who it was.", path: ["username"] });

export const coverInput = z.object({ name: need(1, 60, "The name"), layout: z.enum(TEMPLATE_KEYS), design: coverSchema, artId: link, runId: link });
export const newCoverSchema = coverInput.extend({ /** Puts it to work straight away. */ use: z.object({ as: z.enum(["run", "issue", "trade"]), id: z.uuid() }).nullish() });
export const variantSchema = z.object({ type: z.enum(keys(VARIANTS)), label: may(60, "The label"), coverId: z.uuid(), finish: z.enum(FINISH_KEYS).nullish().transform((v) => v || null) });

/** Every tab sends its own part, and the server leaves the others alone. */
export const interiorPatchSchema = z
  .object({ preset: z.string().max(40), parts: z.object(Object.fromEntries(PART_KEYS.map((k) => [k, PARTS[k].optional()])) as { [K in keyof typeof PARTS]: z.ZodOptional<(typeof PARTS)[K]> }), dress: dressSchema, subImprintId: z.uuid().nullable(), soapbox: z.object({ title: may(80, "The title"), body: may(COMICS.soapbox, "The column"), signature: may(60, "The signature"), pictureId: link }) })
  .partial();
export type InteriorPatch = z.output<typeof interiorPatchSchema>;

const percent = z.number().int().min(0).max(100);
export const splashSchema = z.object({ pictureId: z.uuid("Add a picture first."), caption: may(300, "The caption"), style: z.enum(["FULL_BLEED", "FRAMED", "SPLIT"]), focusX: percent.default(50), focusY: percent.default(35) });
export const recapSchema = z.object({ overrideBody: may(1500, "The recap"), isDisabled: z.boolean() });
export const pinUpSchema = z.object({ pictureId: z.uuid("Add a picture first."), caption: may(200, "The caption"), artistCredit: may(80, "The credit"), pinUpType: z.enum(["SOLO", "TEAM", "VARIANT"]) });
export const adSchema = z.object({ headline: need(2, 80, "The headline"), body: may(400, "The text"), pictureId: link, placement: z.enum(["MID", "END", "BACK"]) });

export const letterSchema = z.object({ subject: may(100, "The subject"), body: need(10, COMICS.letter, "A letter"), issueId: link });
export const replySchema = z.object({ response: may(COMICS.letter, "Your answer") });
export const reportSchema = z.object({ note: need(3, 500, "The reason") });

export const readingOrderSchema = z.object({ title: need(3, 80, "The title"), description: need(10, 1000, "The description") });
export const entrySchema = z.object({ issueId: z.uuid(), note: may(200, "The note") });
export const entriesSchema = z.object({ entries: z.array(z.object({ issueId: z.uuid(), note: may(200, "The note") })).max(COMICS.orderEntries, `A reading order holds at most ${COMICS.orderEntries} issues.`) });
export const progressSchema = z.object({ issueId: z.uuid(), place: z.number().min(0).max(1), done: z.boolean().default(false) });

export const noPrizeSchema = z.object({ runId: z.uuid("Choose the run."), issueId: link, description: need(20, 1500, "The description"), explanation: may(1500, "Your explanation") });
export const imprintSchema = z.object({ name: need(2, 30, "The name"), logoId: link });

export const tradeSchema = z.object({
  title: need(2, 80, "The title"),
  subtitle: may(120, "The subtitle"),
  spineText: may(60, "The spine"),
  backBlurb: may(1200, "The back cover"),
  volumeNumber: z.number().int().min(1, "Volumes start at 1.").max(999),
  extras: z.object({ pinUps: z.boolean(), soapbox: z.boolean(), covers: z.boolean() }),
});
export type TradeExtras = z.output<typeof tradeSchema>["extras"];
export const tradePatchSchema = tradeSchema.partial().extend({ coverId: z.uuid().nullable().optional(), issues: z.array(z.uuid()).max(100, "A book holds at most a hundred issues.").optional() });
export const pickSchema = z.object({ runId: z.uuid(), blurb: need(10, 300, "The blurb") });
