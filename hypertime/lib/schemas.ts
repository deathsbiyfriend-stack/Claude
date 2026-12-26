import { z } from "zod";
import { ATTRIBUTE_KEYS } from "./attributes";
import { RULES } from "./rules";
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
});

export const threadPatchSchema = z.object({
  locked: z.boolean().optional(),
  pinned: z.boolean().optional(),
  themeSongUrl: z.union([z.literal(""), audioUrl]).optional(),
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

export const abilitySchema = z.object({
  name: trimmed(2, 60, "The ability name"),
  description: trimmed(10, 600, "The description"),
  type: z.enum(["ACTIVE", "PASSIVE", "TRAVEL"]),
  attribute: z.enum(ATTRIBUTE_KEYS),
  cost: z.number("Enter a number.").int().min(0).max(RULES.maxCost, `Cost can be at most ${RULES.maxCost}.`),
  cooldown: z.number("Enter a number.").int().min(0).max(RULES.maxCooldown, `Cooldown can be at most ${RULES.maxCooldown}.`),
});

export const characterSchema = z
  .object({
    name: trimmed(2, 60, "The name"),
    kind: z.enum(["CANON", "ORIGINAL"], "Choose canon or original."),
    alias: optionalText(60, "The alias"),
    species: optionalText(60, "Species"),
    factionId: z.uuid().nullish(),
    backstory: trimmed(80, 12_000, "The backstory"),
    portraitUrl: z.union([z.literal(""), storedImage]).nullish().transform((v) => v || null),
    stats: statsSchema,
    abilities: z.array(abilitySchema).max(RULES.maxActive + RULES.maxPassive + RULES.maxTravel),
    cosmetics: z.array(z.uuid()).max(3).default([]),
  })
  .superRefine((value, ctx) => {
    const count = (type: string) => value.abilities.filter((a) => a.type === type).length;
    const limit = (type: string, max: number, label: string) => {
      if (count(type) > max) ctx.addIssue({ code: "custom", path: ["abilities"], message: `A character can have at most ${max} ${label}.` });
    };
    limit("ACTIVE", RULES.maxActive, "active abilities");
    limit("PASSIVE", RULES.maxPassive, "passive abilities");
    limit("TRAVEL", RULES.maxTravel, "travel ability");
    value.abilities.forEach((a, i) => {
      if (a.type === "ACTIVE" && a.cost > value.stats.energy)
        ctx.addIssue({ code: "custom", path: ["abilities", i, "cost"], message: `Costs more energy than the character has (${value.stats.energy}).` });
    });
  });

export type CharacterInput = z.input<typeof characterSchema>;

export const reviewSchema = z
  .object({
    targetType: z.enum(["CHARACTER", "POST", "CODEX"]),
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
    z.object({ type: z.literal("item"), itemId: z.uuid() }),
    z.object({ type: z.literal("yield") }),
  ]),
  narration: z.string().trim().max(20_000).default(""),
});

export const buySchema = z.object({
  itemId: z.uuid(),
  characterId: z.uuid().nullish(),
  attribute: z.enum(ATTRIBUTE_KEYS).nullish(),
});
export const rankTokenSchema = z.object({ itemId: z.uuid(), characterId: z.uuid() });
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
});

export const factionSchema = z.object({
  name: trimmed(3, 60, "The name"),
  motto: trimmed(3, 140, "The motto"),
  about: trimmed(20, 3000, "The description"),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, "Pick a colour."),
});
