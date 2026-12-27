import type { Prisma } from "../generated/prisma/client";

const cosmetic = (sku: string, cosmeticType: "OUTFIT" | "EMBLEM" | "WEAPON" | "BANNER", name: string, cost: number, description: string, design: Record<string, string>): Prisma.ShopItemCreateManyInput => ({
  sku, name, description, cost, type: "COSMETIC", cosmeticType, design,
});

/** What a new forum sells, besides the card pieces and fonts. lib/pricing.ts explains the prices. */
export const SHOP: Prisma.ShopItemCreateManyInput[] = [
  { sku: "rank-token", name: "Rank token", description: "Moves one character up to the next rank, straight away. Everything they trained comes with them, and the new points follow the shape of their build.", type: "RANK_UP", cost: 640 },
  { sku: "attribute-5", name: "Training montage", description: "Adds 5 to one attribute, straight away. You choose which. It makes a character stronger within their rank.", type: "ATTRIBUTE_UP", cost: 40, value: 5 },
  { sku: "resistance-minor", name: "Second resistance", description: "One approved character takes a quarter less from one more damage type.", type: "RESISTANCE", cost: 400, value: 1 },
  { sku: "resistance-major", name: "Major resistance", description: "Raises a character’s only resistance, so that damage type does half as much to them.", type: "RESISTANCE", cost: 1000, value: 2 },
  { sku: "health-pack", name: "Health pack", description: "Restores 80 HP. Using one takes your turn.", type: "CONSUMABLE", cost: 40, value: 80 },
  { sku: "lazarus-vial", name: "Lazarus vial", description: "Restores 200 HP. Side effects are between you and your moderator.", type: "CONSUMABLE", cost: 100, value: 200 },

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
