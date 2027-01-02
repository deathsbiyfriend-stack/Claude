import { z } from "zod";
import { CANON_ICONS, PIN_ICON_KEYS } from "./icons";
import { ATLAS, MODES } from "./rules";
import { geometrySchema } from "./shapes";

const words = (min: number, max: number, what: string) => z.string().trim().min(min, `${what} needs at least ${min} characters.`).max(max, `Keep ${what.toLowerCase()} under ${max} characters.`);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #C9A227.");
const maybe = z.uuid("Choose a place from the list.").nullable();

/** Only what is sent changes. */
export const presenceSchema = z
  .object({ mode: z.enum(MODES), regionId: maybe, pinId: maybe, homeRegionId: maybe, homePinId: maybe, toRegionId: maybe, offersMove: z.boolean() })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), "There is nothing to change.");
export const moveSchema = z.object({ regionId: z.uuid("Choose a place from the list."), pinId: z.uuid().nullish() });

const pinFields = { name: words(2, 60, "The name"), about: z.string().trim().max(400, "Keep this under 400 characters."), x: z.number("Choose a spot on the map."), y: z.number("Choose a spot on the map."), icon: z.enum([...PIN_ICON_KEYS, ...CANON_ICONS], "Choose a picture from the list."), color: color.nullable() };
export const pinSchema = z.object({ ...pinFields, about: pinFields.about.default(""), color: pinFields.color.default(null) });
export const pinPatchSchema = z.object(pinFields).partial().refine((v) => Object.values(v).some((x) => x !== undefined), "There is nothing to change.");

const placeFields = { name: words(2, 60, "The name"), about: z.string().trim().max(400, "Keep this under 400 characters."), geometry: geometrySchema, color, kind: z.enum(["PLACE", "ZONE"]), isHidden: z.boolean() };
export const placeSchema = z.object({ ...placeFields, about: placeFields.about.default(""), kind: placeFields.kind.default("PLACE"), isHidden: placeFields.isHidden.default(false) });
export const placePatchSchema = z
  .object({ ...placeFields, /** A team, INDEPENDENT, DISPUTED or nobody. Saying so locks it, until somebody unlocks it. */ controllingFaction: z.string().max(60).nullable(), controlLocked: z.boolean() })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), "There is nothing to change.");

export const incidentSchema = z.object({
  regionId: z.uuid("Choose a place from the list."),
  title: words(3, 120, "The title"),
  about: z.string().trim().max(600, "Keep this under 600 characters.").default(""),
  kind: z.enum(["CUSTOM", "CRISIS"]).default("CUSTOM"),
  color: color.nullish(),
  threadId: z.uuid().nullish(),
  /** Empty means until somebody takes it down. */
  days: z.union(ATLAS.incidentDays.map((d) => z.literal(d)), "Choose how long it stays.").nullish(),
});

/** Where something is set, from any of the forms that ask. Null takes it away again. */
export const placeIdSchema = z.uuid("Choose a place from the list.").nullish();
