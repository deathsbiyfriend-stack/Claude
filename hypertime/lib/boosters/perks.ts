/**
 * What boosting the Discord server brings. Safe to use in the browser.
 *
 * Boosters get looks, convenience, coins and thanks. They never get anything that helps in a fight, and never
 * easier rules: NEVER below is the promise the /boost page makes. Everything but the coins is only lent, and
 * follows User.boosterTier, so when that number goes back to 0 there is nothing left to take away.
 */
export type Tier = 0 | 1 | 2 | 3;
export const TOP_TIER = 3;

type TierInfo = { name: string; boosts: number; color: string; stipend: number; /** More characters than anybody else may have. */ places: number; /** More NPCs than anybody else may have. */ npcs: number; looks: number };
const TIERS: Record<Tier, TierInfo> = {
  0: { name: "Member", boosts: 0, color: "#7d8bb8", stipend: 0, places: 0, npcs: 0, looks: 6 },
  1: { name: "Ally", boosts: 1, color: "#d9a441", stipend: 200, places: 1, npcs: 3, looks: 7 },
  2: { name: "Patron", boosts: 2, color: "#ffc629", stipend: 500, places: 2, npcs: 5, looks: 8 },
  3: { name: "Guardian", boosts: 3, color: "#ffe08a", stipend: 900, places: 3, npcs: 10, looks: 10 },
};
export const asTier = (n: number): Tier => Math.min(TOP_TIER, Math.max(0, Math.trunc(n))) as Tier;
export const tierInfo = (tier: number) => TIERS[asTier(tier)];
export const tierName = (tier: number) => tierInfo(tier).name;

/** How many NPCs everybody can have. lib/npcs/limits.ts takes it from here. */
export const EACH_NPCS = 5;

/** Paid once in a lifetime, with somebody's first boost. */
export const WELCOME_COINS = 1000;
/** How long the perks stay after the last boost ends, and when to remind them. */
export const GRACE_DAYS = 7;
export const REMIND_DAYS_LEFT = 2;
/** New card pieces are for boosters only for this long. */
export const EARLY_DAYS = 7;
/** Trophies for months in a row. These are kept. */
export const MILESTONES = [
  { months: 6, sku: "card-plate-sixmonths", words: "six months" },
  { months: 12, sku: "card-plate-oneyear", words: "a whole year" },
] as const;

/** Boosters pay half for card pieces, and the same as everybody for everything else. */
export const priceFor = (item: { cost: number; cosmeticType?: string | null }, tier: number) => (tier > 0 && item.cosmeticType === "CARD" ? Math.floor(item.cost / 2) : item.cost);

/** What makes a character stronger, or keeps them standing. Coins that came with a boost cannot buy these. */
const STRENGTH = ["RANK_UP", "ATTRIBUTE_UP", "RESISTANCE", "CONSUMABLE"];
export const isStrength = (type: string) => STRENGTH.includes(type);

/** Whole months between two moments. The 31st counts as reached on the last day of a shorter month. */
export function monthsBetween(from: Date, to: Date) {
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  const lastDay = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(from.getUTCDate(), lastDay);
  const reached = to.getUTCDate() > day || (to.getUTCDate() === day && to.getUTCHours() * 60 + to.getUTCMinutes() >= from.getUTCHours() * 60 + from.getUTCMinutes());
  return Math.max(0, months - (reached ? 0 : 1));
}
/** "2027-01". Months start at midnight UTC, for everybody at once. */
export const periodOf = (at: Date) => at.toISOString().slice(0, 7);

/** Word for word what the /boost page promises. */
export const NEVER = [
  ["Immunity grants", "Admin-only, two-mod, taxed."],
  ["Stat or attribute upgrades outside the shop", "Shop caps at rank-scaled pricing."],
  ["Extra ability slots", "Direct combat power."],
  ["FaceClaim priority or bypass", "First-come-first-served."],
  ["Moderation leniency", "Bans, denials, and comments are identical."],
  ["Combat advantages", "No initiative, damage, or crit edge."],
] as const;

/** Said when somebody tries to save a card with a piece they had on loan. */
export const PERK_ENDED = "This item was a booster perk and has ended.";

type Cell = string | boolean;
type Perk = { what: string; about?: string; tiers: [ally: Cell, patron: Cell, guardian: Cell] };
/** The whole table on the /boost page. Numbers come from the tiers above, so the page cannot promise anything else. */
const each = (say: (t: TierInfo) => string): Perk["tiers"] => [say(TIERS[1]), say(TIERS[2]), say(TIERS[3])];
export const PERKS: { title: string; rows: Perk[] }[] = [
  {
    title: "Looks",
    rows: [
      { what: "Patron’s Gold frame, Gilded Motes and Golden Shimmer", about: "A frame, an aura and a touch effect for your characters’ cards.", tiers: [true, true, true] },
      { what: "Guardian Aurora and Patron’s Script", about: "Another aura, and a nameplate in gold letters.", tiers: [false, true, true] },
      { what: "Guardian’s Halo", about: "The only frame with a light that moves.", tiers: [false, false, true] },
      { what: "The gold § mark", about: "On your characters’ cards and your profile.", tiers: ["Gold", "Gold and teal", "Gold that gleams"] },
      { what: "The Booster role on Discord, with its colour", about: "Discord gives it to you by itself.", tiers: [true, true, true] },
      { what: "New card decorations a week early", about: "When something new arrives in the shop.", tiers: [true, true, true] },
      { what: "An emoji of your own on Discord", about: "Send your picture to staff. They have to approve it.", tiers: [false, false, true] },
    ],
  },
  {
    title: "Room and time",
    rows: [
      { what: "Places for more characters", about: "Canon or original, on top of what everybody has.", tiers: each((t) => `${t.places} more`) },
      { what: "Places for more NPCs", about: `Supporting cast. Everybody else can have ${EACH_NPCS}.`, tiers: each((t) => `${t.npcs} more`) },
      { what: "Looks for each character", about: `Everybody else can have ${TIERS[0].looks}.`, tiers: each((t) => String(t.looks)) },
      { what: "Your character sheets are read first", about: "Sooner, not more kindly. Every rule stays the same.", tiers: [true, true, true] },
      { what: "A private boosters’ channel on Discord", tiers: [true, true, true] },
    ],
  },
  {
    title: "Coins",
    rows: [
      { what: "A thank-you with your first boost", about: "Once for each player.", tiers: each(() => WELCOME_COINS.toLocaleString("en-US")) },
      { what: "Every month", about: "On the first of the month.", tiers: each((t) => String(t.stipend)) },
      { what: "Half price on card decorations", about: "Only on looks for cards. Everything else costs the same for everybody.", tiers: [true, true, true] },
    ],
  },
  {
    title: "Thanks",
    rows: [
      { what: "Your name on the Patrons page", about: "And in the thank-you Skeets posts every month.", tiers: [true, true, true] },
      { what: "Nameplates at six months and at a year", about: "For boosting without a break. You keep these.", tiers: [true, true, true] },
    ],
  },
];
/** What each tier puts on a card, for showing it off. */
export const DRESSED: Record<1 | 2 | 3, { frame: "patron" | "guardian"; aura: "motes" | "aurora"; plate: "none" | "patron"; hover: "gilded" }> = {
  1: { frame: "patron", aura: "motes", plate: "none", hover: "gilded" },
  2: { frame: "patron", aura: "aurora", plate: "patron", hover: "gilded" },
  3: { frame: "guardian", aura: "aurora", plate: "patron", hover: "gilded" },
};
