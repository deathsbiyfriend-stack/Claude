import { z } from "zod";
import { placeIdSchema } from "./atlas/schemas";
import { HOURS, JOINS } from "./nemesis/schemas";
import { openFields, twoNames } from "./skirmish/schemas";
import { ATTRIBUTE_KEYS } from "./attributes";
import { slotName } from "./ability-text";
import { clash, DAMAGE, DAMAGE_KEYS, DRAWBACK_KEYS, drawbackOf, EXTRA_KEYS, extraOf, extraSuits, isDamageType, ORIGIN_KEYS, weaknessKey } from "./powers";
import { nameKey } from "./names";
import { RULES } from "./rules";
import { effortSchema, restraintField, scaleField } from "./scale/schemas";
import { energyCost, isMove, MOST_ABILITIES } from "./stats";
import { kindOf, lengthsOf, REACH_KEYS, readSupport, SUPPORT_KINDS, TWIST_KEYS, twistOf } from "./support";
import { MOST_TEAMS } from "./teams";
import { CLOSING_LIMIT, ENDINGS } from "./threads/turns";
import { tidySong, youtubeVideo } from "./youtube";

const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? `${label} is required.` : `${label} needs at least ${min} characters.`)
    .max(max, `${label} can be at most ${max} characters.`);

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} can be at most ${max} characters.`)
    .optional()
    .transform((v) => v || undefined);

/** Files we stored ourselves, or art that ships with the site. Never an arbitrary remote address. */
export const storedImage = z.string().regex(/^\/(api\/files\/[a-z0-9-]+\.webp|art\/[a-z0-9/-]+\.webp)$/, "Upload the image instead of linking to it.");

/** A YouTube video, or an audio file: ours or on the web. */
export const audioUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => youtubeVideo(v) !== null || /^\/audio\/[a-z0-9-]+\.mp3$/.test(v) || /^https:\/\/\S+\.(mp3|ogg|oga|m4a|aac|wav|flac|opus)(\?\S*)?$/i.test(v), {
    message: "Use a link to a YouTube video, or a direct https link to an audio file ending in .mp3, .ogg or .m4a. Playlists and Spotify pages will not play.",
  })
  .overwrite(tidySong);
const optionalAudio = z.union([z.literal(""), audioUrl]).optional().transform((v) => v || null);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(1, "Enter your password.").max(200),
});

const emailAddress = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));
// bcrypt only reads the first 72 bytes, so refuse anything longer instead of ignoring the rest.
const newPassword = z
  .string()
  .min(8, "Passwords need at least 8 characters.")
  .refine((v) => new TextEncoder().encode(v).length <= 72, "Passwords can be at most 72 bytes long.");

export const registerSchema = z.object({
  email: emailAddress,
  username: z
    .string()
    .trim()
    .min(3, "Usernames need at least 3 characters.")
    .max(24, "Usernames can be at most 24 characters.")
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens and underscores only."),
  password: newPassword,
});

const token = z.string().min(20, "That link is not complete. Copy all of it.").max(100);
export const forgotSchema = z.object({ email: emailAddress });
export const resetSchema = z.object({ token, password: newPassword });
export const confirmSchema = z.object({ token });
const current = z.string().min(1, "Enter your current password.").max(200);
export const changeEmailSchema = z.object({ email: emailAddress, current });
export const changePasswordSchema = z.object({ current, password: newPassword });

const linkCode = z.string().trim().min(8, "Codes have eight letters and numbers.").max(20, "Codes have eight letters and numbers.");
export const linkCodeSchema = z.object({ code: linkCode });
export const alertsSchema = z.object({ alerts: z.enum(["MAIN", "ALL", "OFF"]) });

export const banSchema = z.object({
  userId: z.uuid(),
  days: z.number().int().min(1).max(3650).nullable(),
  reason: trimmed(3, 500, "The reason"),
});

export const MAX_PICTURES = 10;
export const postContent = trimmed(1, 20_000, "Your post").refine((v) => (v.match(/!\[[^\]]*\]\(/g)?.length ?? 0) <= MAX_PICTURES, `A post can hold at most ${MAX_PICTURES} pictures.`);

export const threadSchema = z.object({
  title: trimmed(4, 120, "The title"),
  category: z.string("Choose a board.").min(1, "Choose a board.").max(80),
  content: postContent,
  characterId: z.uuid().nullish(),
  factionId: z.uuid().nullish(),
  themeSongUrl: optionalAudio,
  continues: z.uuid().nullish(),
  /** Where it is set. Left out, it is where its board is, and null is nowhere. */
  locationRegionId: placeIdSchema,
  locationPinId: z.uuid().nullish(),
  timeline: z.lazy(() => threadPlaceSchema).nullish(),
});

/** A boss fight begins as a thread, with the Nemesis speaking first. */
export const bossThreadSchema = z.object({
  title: trimmed(4, 120, "The title"),
  category: z.string("Choose a board.").min(1, "Choose a board.").max(80),
  content: postContent,
  themeSongUrl: optionalAudio,
  join: z.enum(JOINS, "Say who may join."),
  seats: z.number().int().min(1).max(10),
  hours: z.number().refine((h) => (HOURS as readonly number[]).includes(h), "Choose how long everybody has."),
  invites: z.array(z.uuid()).max(10, "Ten invitations are enough to begin with.").default([]),
});

/** A skirmish opens in a thread that is there already, or begins one of its own. */
export const skirmishSchema = z
  .object({
    ...openFields,
    place: z.union([
      z.object({ threadId: z.uuid() }),
      z.object({
        /** Without one, it is called after the two sides. */
        title: z.union([z.literal(""), trimmed(4, 120, "The title")]),
        category: z.string("Choose a board.").min(1, "Choose a board.").max(80),
        content: postContent,
        themeSongUrl: optionalAudio,
      }),
    ]),
  })
  .refine(twoNames.check, twoNames.say);

// ---- The Time Stream

/** Where an event goes: beside another one, or at the end of the era. */
const reference = z.union([z.literal("end"), z.uuid()], "Choose where it goes.");
const direction = z.enum(["after", "before"]);
const eventWords = { title: trimmed(3, 120, "The title"), description: trimmed(10, 5000, "The description").refine((v) => (v.match(/!\[[^\]]*\]\(/g)?.length ?? 0) <= MAX_PICTURES, `An event can hold at most ${MAX_PICTURES} pictures.`) };
const eventLinks = {
  dateLabel: z.string().trim().max(60, "Keep this under 60 characters.").nullish().transform((v) => (v === undefined ? undefined : v || null)),
  characterIds: z.array(z.uuid()).max(12, "Choose at most twelve characters.").transform((ids) => [...new Set(ids)]),
  faction: z.string().max(60).nullish(),
  causedByEventId: z.uuid().nullish(),
  threadId: z.uuid().nullish(),
  /** Left out, it is where its thread is set. */
  locationRegionId: placeIdSchema,
};
export const eventSchema = z.object({
  ...eventWords,
  ...eventLinks,
  characterIds: eventLinks.characterIds.default([]),
  eraId: z.uuid("Choose an era."),
  branchId: z.uuid().nullish(),
  reference: reference.default("end"),
  direction: direction.default("after"),
});
/** Only what is sent changes. A new era without a place means the end of it. */
export const eventPatchSchema = z
  .object({ ...eventWords, ...eventLinks, eraId: z.uuid("Choose an era."), reference, direction, /** Turns a Fixed Point back into an ordinary event. */ unfix: z.literal(true) })
  .partial();
export const eraPatchSchema = z
  .object({ name: trimmed(2, 40, "The name"), description: trimmed(1, 240, "The description"), color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #C9A227.") })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), "There is nothing to change.");
export const branchSchema = z.object({ name: trimmed(2, 60, "The name"), description: trimmed(1, 2000, "The description"), splitEventId: z.uuid() });
export const reportSchema = z.object({ reason: trimmed(5, 500, "The reason") });
/** From the form for a new thread: where on the Time Stream it takes place. */
export const threadPlaceSchema = z.object({ eraId: z.uuid(), reference: reference.default("end"), direction: direction.default("after"), summary: z.string().trim().max(1000, "Keep this under 1,000 characters.").default("") });

/** How a story ends, and the last words of whoever closes it. */
export const closeSchema = z.object({ ending: z.enum(ENDINGS).nullish(), closing: z.string().trim().max(CLOSING_LIMIT, `Keep this under ${CLOSING_LIMIT} characters.`).nullish() });
/** Which of their characters somebody means. */
export const partSchema = z.object({ characterId: z.uuid() });
export const stepOutSchema = partSchema.extend({ out: z.boolean().default(true) });

export const threadPatchSchema = z.object({
  pinned: z.boolean().optional(),
  themeSongUrl: z.union([z.literal(""), audioUrl]).optional(),
  locationRegionId: placeIdSchema,
  locationPinId: z.uuid().nullish(),
});

export const postSchema = z.object({
  threadId: z.uuid(),
  content: postContent,
  characterId: z.uuid().nullish(),
  parentId: z.uuid().nullish(),
});

const attribute = z
  .number("Enter a number.")
  .int("Use whole numbers.")
  .min(RULES.attributeMin, `Each attribute needs at least ${RULES.attributeMin}.`)
  .max(9999);
export const statsSchema = z.object(Object.fromEntries(ATTRIBUTE_KEYS.map((k) => [k, attribute])) as Record<(typeof ATTRIBUTE_KEYS)[number], typeof attribute>);

/** What an attack is made of, or what a character cannot stand: Kryptonite, yellow light, wood. */
const sourceName = trimmed(2, 30, "The name").refine((v) => nameKey(v).length > 0, "Use letters or numbers.");

export const abilitySchema = z.object({
  name: trimmed(2, 60, "The ability name"),
  description: trimmed(10, 600, "The description"),
  type: z.enum(["ACTIVE", "SUPPORT", "PASSIVE", "TRAVEL"]),
  attribute: z.enum(ATTRIBUTE_KEYS),
  cost: z.number("Enter a number.").int().min(0).max(RULES.maxCost, `Cost can be at most ${RULES.maxCost}.`),
  cooldown: z.number("Enter a number.").int().min(0).max(RULES.maxCooldown, `Cooldown can be at most ${RULES.maxCooldown}.`),
  damageType: z.enum(DAMAGE_KEYS).nullish().transform((v) => v ?? null),
  extra: z.enum(EXTRA_KEYS).nullish().transform((v) => v ?? null),
  origin: z.enum(ORIGIN_KEYS).default("innate"),
  sources: z.array(sourceName).max(2, "Name at most two things.").default([]),
  // Only on support moves: what it does, who it reaches, for how long, and the one twist it may have.
  support: z.enum(SUPPORT_KINDS).nullish().transform((v) => v ?? null),
  reach: z.enum(REACH_KEYS).nullish().transform((v) => v ?? null),
  lasts: z.number().int().nullish().transform((v) => v ?? null),
  twist: z.enum(TWIST_KEYS).nullish().transform((v) => v ?? null),
});
type AbilityData = z.output<typeof abilitySchema>;

/** What is wrong with a support move, field by field. */
function supportProblems(a: AbilityData): [field: string, message: string][] {
  if (!a.support) return [["support", "Choose what it does."]];
  const kind = kindOf(a.support);
  const lengths = lengthsOf(a.support);
  const wait = (n: number) => `${n} ${n === 1 ? "turn" : "turns"}`;
  return [
    ...(!a.reach || !kind.reach.includes(a.reach) ? [["reach", "Choose who it is for."] as [string, string]] : []),
    ...(lengths.length > 0 && !lengths.includes(a.lasts ?? 0) ? [["lasts", `It can last ${lengths[0]} to ${lengths.at(-1)} turns.`] as [string, string]] : []),
    ...(a.twist && !twistOf(a.twist)!.for.includes(a.support) ? [["twist", `That does not go with ${kind.label.toLowerCase()}.`] as [string, string]] : []),
    ...(a.twist && a.extra ? [["twist", "Choose one extra."] as [string, string]] : []),
    ...(a.extra && a.extra !== "ultimate" ? [["extra", "Only attacks can do that."] as [string, string]] : []),
    ...(a.cost < kind.minCost ? [["cost", `${kind.label} costs at least ${kind.minCost}.`] as [string, string]] : []),
    ...(a.cooldown < kind.minCooldown ? [["cooldown", `${kind.label} needs a cooldown of at least ${wait(kind.minCooldown)}.`] as [string, string]] : []),
  ];
}

const why = (needed: boolean) => (needed ? trimmed(10, 300, "The reason") : z.string().trim().max(300, "The reason can be at most 300 characters.").default(""));
export const weaknessSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("broad"), type: z.enum(DAMAGE_KEYS, "Choose a damage type."), why: why(false) }),
  z.object({ kind: z.literal("specific"), source: sourceName, why: why(true) }),
  z.object({ kind: z.literal("suppress"), source: sourceName, why: why(true) }),
  z.object({ kind: z.literal("drawback"), drawback: z.enum(DRAWBACK_KEYS, "Choose a limit."), why: why(false) }),
]);

export const characterSchema = z
  .object({
    name: trimmed(2, 60, "The name"),
    kind: z.enum(["CANON", "ORIGINAL"], "Choose canon or original."),
    alias: optionalText(60, "The alias"),
    species: optionalText(60, "Species"),
    // The main team first. Left out, a sheet that exists keeps the teams it has.
    factionIds: z
      .array(z.uuid())
      .transform((ids) => [...new Set(ids)])
      .refine((ids) => ids.length <= MOST_TEAMS, "A character can have a main team and up to four sub-teams.")
      .optional(),
    backstory: trimmed(80, 12_000, "The backstory"),
    portraitUrl: z.union([z.literal(""), storedImage]).nullish().transform((v) => v || null),
    stats: statsSchema,
    abilities: z.array(abilitySchema).max(MOST_ABILITIES.ACTIVE + MOST_ABILITIES.PASSIVE + MOST_ABILITIES.TRAVEL),
    weaknesses: z.array(weaknessSchema).min(1, "Choose at least one weakness.").max(RULES.maxWeaknesses, `Choose at most ${RULES.maxWeaknesses}.`),
    /** Left out, a new character gets what the built-in list says, and one that exists keeps what it has. */
    scale: scaleField.optional(),
    restraint: restraintField.nullish().transform((v) => v ?? null),
    resistance: z.object({ type: z.enum(DAMAGE_KEYS), origin: z.enum(ORIGIN_KEYS) }).nullish().transform((v) => v ?? null),
    cosmetics: z.array(z.uuid()).max(3).default([]),
    /** Which unfinished sheet this was, so that it can be let go of. A new NPC has a draft of its own. */
    draft: z.enum(["character", "npc"]).default("character"),
  })
  .superRefine((value, ctx) => {
    const count = (type: string) => value.abilities.filter((a) => a.type === type).length;
    const limit = (type: string, max: number, label: string) => {
      if (count(type) > max) ctx.addIssue({ code: "custom", path: ["abilities"], message: `A character can have at most ${max} ${label}.` });
    };
    // Rank decides the exact number, and only the server knows the ranks: see checkAbilities in lib/characters.ts.
    if (value.abilities.filter(isMove).length > MOST_ABILITIES.ACTIVE) ctx.addIssue({ code: "custom", path: ["abilities"], message: `A character can have at most ${MOST_ABILITIES.ACTIVE} ${slotName("ACTIVE", value.abilities)}.` });
    limit("PASSIVE", MOST_ABILITIES.PASSIVE, "passive abilities");
    limit("TRAVEL", MOST_ABILITIES.TRAVEL, "travel ability");
    value.abilities.forEach((a, i) => {
      if (!isMove(a)) return;
      const issue = (field: string, message: string) => ctx.addIssue({ code: "custom", path: ["abilities", i, field], message });
      if (a.type === "SUPPORT") for (const [field, message] of supportProblems(a)) issue(field, message);
      else if (!a.damageType) issue("damageType", "Choose what kind of damage it does.");
      const extra = extraOf(a.extra);
      if (a.type === "ACTIVE" && extra?.only && !extraSuits(a.extra, a.damageType)) issue("extra", `Only ${extra.only.map((t) => DAMAGE[t].label.toLowerCase()).join(" and ")} attacks can do that.`);
      if (extra?.minCooldown && a.cooldown < extra.minCooldown) issue("cooldown", `${extra.label} needs a cooldown of at least ${extra.minCooldown}.`);
      if (extra?.minCost && a.cost < extra.minCost) issue("cost", `${extra.label} costs at least ${extra.minCost}.`);
      const cost = energyCost({ ...a, support: a.type === "SUPPORT" ? readSupport(a) : null }, value.weaknesses);
      if (cost > value.stats.energy) issue("cost", `Costs ${cost} energy ${cost > a.cost ? "with everything added, and" : "and"} the character has ${value.stats.energy}.`);
    });

    const { weaknesses } = value;
    const attacks = value.abilities.filter(isMove);
    const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (weaknesses.length > 0 && !weaknesses.some((w) => w.kind === "broad")) issue(["weaknesses"], "One weakness has to be a damage type.");
    if (weaknesses.some((w, i) => weaknesses.slice(0, i).some((x) => weaknessKey([x]) === weaknessKey([w])) || (w.kind === "drawback" && weaknesses.findIndex((x) => x.kind === "drawback") !== i))) issue(["weaknesses"], "Choose two different weaknesses.");
    if (weaknesses.some((w) => w.kind === "suppress") && value.resistance?.origin !== "gear" && !attacks.some((a) => a.origin === "gear"))
      issue(["weaknesses", weaknesses.findIndex((w) => w.kind === "suppress"), "kind"], "They have nothing to shut down. Mark an ability or their resistance as gear first.");
    if (drawbackOf(weaknesses) && attacks.length === 0) issue(["weaknesses", weaknesses.findIndex((w) => w.kind === "drawback"), "kind"], "They need an attack or a support move for this to limit.");
    const against = value.resistance && clash(weaknesses, value.resistance.type);
    if (against) issue(["resistance"], against);
  });

export type CharacterInput = z.input<typeof characterSchema>;

/** The same sheet for an NPC. They are neither canon nor original, and staff can make one for the whole forum. */
export const npcSchema = z.preprocess((sheet) => (sheet && typeof sheet === "object" ? { ...sheet, kind: "ORIGINAL" } : sheet), characterSchema.safeExtend({ forForum: z.boolean().default(false) }));
export const npcDeleteSchema = z.object({ reason: optionalText(280, "The reason") });
/** A username, or null to make them one of the forum's. */
export const npcMoveSchema = z.object({ to: z.string().trim().min(3, "Type a username.").max(24).nullable() });

export const immunitySchema = z
  .object({
    kind: z.enum(["type", "source"]),
    subject: z.string().trim().max(30),
    reason: trimmed(40, 1000, "The reason"),
    weakness: sourceName,
    weaknessReason: trimmed(10, 300, "The reason"),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "type" && v.subject === "kinetic") ctx.addIssue({ code: "custom", path: ["subject"], message: "Nobody can be immune to kinetic damage. Everybody has to be able to throw a punch." });
    else if (v.kind === "type" && !isDamageType(v.subject)) ctx.addIssue({ code: "custom", path: ["subject"], message: "Choose a damage type." });
    else if (v.kind === "source" && nameKey(v.subject).length < 2) ctx.addIssue({ code: "custom", path: ["subject"], message: "Say what no longer shuts them down." });
  });
export const immunityDecisionSchema = z.object({ action: z.enum(["GRANT", "DENY", "END"]), reason: optionalText(500, "The reason") }).refine((v) => v.action !== "DENY" || v.reason, { path: ["reason"], message: "Tell them why." });

export const reviewSchema = z
  .object({
    targetType: z.enum(["CHARACTER", "POST", "CODEX", "TIMELINE_EVENT", "THREAT_FILE", "COMIC_RUN", "COMIC_COVER", "COMIC_AD", "NO_PRIZE", "MAP_PIN"]),
    targetId: z.uuid(),
    action: z.enum(["APPROVE", "DENY", "RELEASE_COMMENT", "HIDE_COMMENT"]),
    comment: optionalText(2000, "The comment"),
    // When the reviewed work was last changed, as the moderator saw it. Stops an edit slipping in under an approval.
    seen: z.coerce.date().optional(),
  })
  .refine((v) => v.action !== "DENY" || Boolean(v.comment), { path: ["comment"], message: "Say what needs to change. The player sees this." })
  .refine((v) => v.targetType === "POST" || !v.action.endsWith("_COMMENT"), { path: ["action"], message: "Only post comments can be released." });

export const challengeSchema = z.object({ threadId: z.uuid(), attackerId: z.uuid(), defenderId: z.uuid() });
export const respondSchema = z.object({ encounterId: z.uuid(), accept: z.boolean() });
export const resolveSchema = z.object({
  encounterId: z.uuid(),
  attackerId: z.uuid(),
  defenderId: z.uuid(),
  action: z.discriminatedUnion("type", [
    z.object({ type: z.literal("strike") }),
    z.object({ type: z.literal("ability"), abilityId: z.uuid() }),
    z.object({ type: z.literal("defend") }),
    z.object({ type: z.literal("prepare") }),
    z.object({ type: z.literal("item"), itemId: z.uuid() }),
    z.object({ type: z.literal("yield") }),
  ]),
  how: effortSchema,
  narration: z.string().trim().max(20_000).default(""),
});

export const buySchema = z.object({
  damageType: z.enum(DAMAGE_KEYS).nullish(),
  origin: z.enum(ORIGIN_KEYS).nullish(),
  itemId: z.uuid(),
  characterId: z.uuid().nullish(),
  attribute: z.enum(ATTRIBUTE_KEYS).nullish(),
});
export const rankUpSchema = z.object({ itemId: z.uuid(), characterId: z.uuid(), to: z.string().max(60), price: z.number().int().min(0).nullable() });
export const equipSchema = z.object({ itemId: z.uuid(), equipped: z.boolean() });

export const codexCategory = z.enum(["CONCEPT", "CHARACTER", "LOCATION", "TEAM"]);
export const codexPatchSchema = z.object({
  title: trimmed(1, 200, "The title").optional(),
  category: codexCategory.optional(),
  summary: z.string().trim().max(1200).optional(),
  content: trimmed(1, 80_000, "The entry").optional(),
  annotation: z.string().trim().max(4000).nullish(),
});
export const codexCreateSchema = z.object({
  title: trimmed(1, 200, "The title"),
  category: codexCategory,
  summary: z.string().trim().max(1200).default(""),
  content: trimmed(20, 80_000, "The entry"),
});
export const askSchema = z.object({ question: trimmed(5, 400, "Your question") });

export const announcementSchema = z.object({ title: trimmed(3, 140, "The title"), content: trimmed(1, 8000, "The announcement"), pinned: z.boolean().default(false) });

export const wantedSchema = z.object({ name: trimmed(2, 60, "The name"), note: optionalText(200, "The note") });

export const rejectSchema = z.object({ reason: trimmed(3, 1000, "The reason") });

export const profileSchema = z.object({
  bio: z.string().trim().max(1000, "Your bio can be at most 1000 characters.").optional(),
  avatarUrl: z.union([z.literal(""), storedImage]).optional(),
  themeSongUrl: z.union([z.literal(""), audioUrl]).optional(),
});

export const ranksSchema = z
  .array(
    z.object({
      rankName: trimmed(2, 30, "The rank name"),
      minTotal: z.number().int().min(0),
      hpBonus: z.number().int().min(0).max(10_000),
      attackBonus: z.number().int().min(0).max(1000),
    }),
  )
  .min(1)
  .refine((r) => r[0].minTotal === 0, "The first rank has to start at 0.")
  .refine((r) => r.every((x, i) => i === 0 || x.minTotal > r[i - 1].minTotal), "Each rank has to start higher than the one before it.");

export const customBannerSchema = z.object({ art: storedImage });

export const boardSchema = z.object({
  name: trimmed(2, 60, "The name"),
  about: trimmed(3, 200, "The description"),
  section: trimmed(2, 40, "The section"),
  art: z.union([z.literal(""), storedImage]).nullish().transform((v) => v || null),
  inCharacter: z.boolean(),
  /** Where new threads on it are set, unless whoever starts one says otherwise. */
  locationRegionId: placeIdSchema,
});

/** Every board there is, from top to bottom. */
export const boardOrderSchema = z.object({ slugs: z.array(z.string().max(120)).min(1).max(1000) });

export const factionSchema = z.object({
  name: trimmed(3, 60, "The name"),
  motto: trimmed(3, 140, "The motto"),
  about: trimmed(20, 3000, "The description"),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, "Pick a colour."),
});
