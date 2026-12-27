/**
 * What every new forum needs: ranks, shop stock, factions and a starter Codex.
 * Safe to run again. It only adds what is missing, so prices and ranks changed in /admin stay put.
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { db } from "../lib/db";
import { DEFAULT_RANKS } from "../lib/stats";
import type { CodexCategory } from "../generated/prisma/enums";
import { CARD_STOCK, FONT_STOCK } from "../lib/cards/stock";
import type { Prisma } from "../generated/prisma/client";

const cosmetic = (sku: string, cosmeticType: "OUTFIT" | "EMBLEM" | "WEAPON" | "BANNER", name: string, cost: number, description: string, design: Record<string, string>): Prisma.ShopItemCreateManyInput => ({
  sku, name, description, cost, type: "COSMETIC", cosmeticType, design,
});

export const SHOP: Prisma.ShopItemCreateManyInput[] = [
  { sku: "rank-token", name: "Rank token", description: "Raises one character to the first point of their next rank. The new points follow the shape of their build.", type: "RANK_UP", cost: 500 },
  { sku: "attribute-5", name: "Training montage", description: "Adds 5 to one attribute of an approved character, straight away.", type: "ATTRIBUTE_UP", cost: 75, value: 5 },
  { sku: "resistance-minor", name: "Second resistance", description: "One approved character takes a quarter less from one more damage type.", type: "RESISTANCE", cost: 200, value: 1 },
  { sku: "resistance-major", name: "Major resistance", description: "Raises a character’s only resistance, so that damage type does half as much to them.", type: "RESISTANCE", cost: 600, value: 2 },
  { sku: "health-pack", name: "Health pack", description: "Restores 80 HP. Using one takes your turn.", type: "CONSUMABLE", cost: 25, value: 80 },
  { sku: "lazarus-vial", name: "Lazarus vial", description: "Restores 200 HP. Side effects are between you and your moderator.", type: "CONSUMABLE", cost: 60, value: 200 },

  cosmetic("outfit-metropolis", "OUTFIT", "Metropolis blue", 80, "Bright blue, red cape, visible from orbit.", { suit: "#2466d8", trim: "#f2c21a", cape: "#d3222f" }),
  cosmetic("outfit-night", "OUTFIT", "Night shift", 80, "Charcoal and black, for people who work rooftops.", { suit: "#5b6478", trim: "#e8b923", cape: "#141a30" }),
  cosmetic("outfit-scarlet", "OUTFIT", "Scarlet runner", 80, "Friction-proof red with gold piping. No cape. Capes drag.", { suit: "#cf1f26", trim: "#f6c51c", cape: "" }),
  cosmetic("outfit-emerald", "OUTFIT", "Emerald corps", 80, "Standard issue in 3,600 sectors.", { suit: "#138a48", trim: "#f0f4f1", cape: "" }),
  cosmetic("outfit-amazon", "OUTFIT", "Island bronze", 80, "Red and bronze plate with a battle cloak.", { suit: "#a8232d", trim: "#e2a733", cape: "#274b9b" }),

  cosmetic("emblem-bolt", "EMBLEM", "Bolt", 40, "For anyone who arrives before the sound does.", { glyph: "bolt" }),
  cosmetic("emblem-shield", "EMBLEM", "Shield", 40, "Five sides and room for a family crest.", { glyph: "shield" }),
  cosmetic("emblem-star", "EMBLEM", "Star", 40, "Cities, islands and at least one starfish.", { glyph: "star" }),
  cosmetic("emblem-ring", "EMBLEM", "Lantern", 40, "Two bars and a circle, charged daily.", { glyph: "lantern" }),
  cosmetic("emblem-wave", "EMBLEM", "Tide", 40, "Three waves for the seven seas.", { glyph: "tide" }),

  cosmetic("weapon-sword", "WEAPON", "Hoplite sword", 60, "Forged on an island that does not appear on charts.", { glyph: "sword" }),
  cosmetic("weapon-trident", "WEAPON", "Trident", 60, "Says who rules without anyone having to ask.", { glyph: "trident" }),
  cosmetic("weapon-bow", "WEAPON", "Longbow", 60, "Trick arrows sold separately.", { glyph: "bow" }),
  cosmetic("weapon-staff", "WEAPON", "Bo staff", 60, "Collapses to fit a belt.", { glyph: "staff" }),
  cosmetic("weapon-mace", "WEAPON", "Nth metal mace", 60, "Ignores magic, gravity and good manners.", { glyph: "mace" }),

  cosmetic("banner-worlds-finest", "BANNER", "World's finest", 120, "Across the top of your profile.", { art: "/art/worlds-finest.webp", position: "50% 42%" }),
  cosmetic("banner-assembled", "BANNER", "Assembled", 120, "Seven of them, in the rain.", { art: "/art/assembled.webp", position: "50% 30%" }),
  cosmetic("banner-gotham", "BANNER", "Gotham skyline", 90, "One searchlight, no clouds.", { art: "/art/boards/gotham.webp", position: "50% 40%" }),
  cosmetic("banner-oa", "BANNER", "Oa at night", 90, "The view from the Citadel.", { art: "/art/boards/oa.webp", position: "50% 45%" }),
];

const FACTIONS: Prisma.FactionCreateManyInput[] = [
  { slug: "justice-league", name: "Justice League", motto: "Earth's first call.", color: "#2f7df6", about: "The standing team for anything one hero cannot handle alone. Members answer to each other, keep a rotation on the Watchtower monitors, and argue about procedure more than they admit." },
  { slug: "lantern-corps", name: "Green Lantern Corps", motto: "In brightest day, in blackest night.", color: "#1fb25a", about: "Interstellar peacekeepers working out of Oa. Two Lanterns to a sector, one ring each, and a very long way between backup." },
  { slug: "legion-of-doom", name: "Legion of Doom", motto: "Everyone here has a better plan than you.", color: "#8b5cf6", about: "Villains who have worked out that losing separately is a choice. Alliances are temporary, the Hall is not." },
  { slug: "titans", name: "Titans", motto: "Nobody's sidekick.", color: "#f0412f", about: "The generation that grew up in the job. Closer to a family than a team, with the arguments to match." },
  { slug: "justice-league-dark", name: "Justice League Dark", motto: "For the problems you cannot punch.", color: "#c9a227", about: "Magic, demons, cursed objects and people who know better than to touch them. They usually touch them." },
];

export async function seedCore() {
  if ((await db.rankThreshold.count()) === 0) await db.rankThreshold.createMany({ data: DEFAULT_RANKS });
  await db.shopItem.createMany({ data: [...SHOP, ...CARD_STOCK, ...FONT_STOCK], skipDuplicates: true });
  await db.faction.createMany({ data: FACTIONS, skipDuplicates: true });

  type Entry = { title: string; category: CodexCategory; summary: string; content: string; infobox: Prisma.InputJsonValue; imageUrl: string | null; sourceUrl: string };
  const codex = JSON.parse(await readFile(new URL("./data/codex.json", import.meta.url), "utf8")) as Entry[];
  await db.codexEntry.createMany({ data: codex.map((e) => ({ ...e, moderationStatus: "APPROVED" as const })), skipDuplicates: true });

  const [ranks, items, factions, entries] = await Promise.all([db.rankThreshold.count(), db.shopItem.count(), db.faction.count(), db.codexEntry.count()]);
  console.log(`Seeded: ${ranks} ranks, ${items} shop items, ${factions} factions, ${entries} Codex entries.`);
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seedCore()
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
}
