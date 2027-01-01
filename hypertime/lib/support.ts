import { isGood, readMake, STATUS, STATUS_KEYS, type StatusKey } from "./powers";
import { RULES } from "./rules";

/**
 * Support: the moves that keep people standing instead of knocking them down. What one does comes from the sheet, the same
 * way as with attacks. Nobody writes a number of their own, and there are no dice. Every list here is closed, and the
 * database only ever stores the keys. How a move plays out is in lib/mending.ts.
 */
const own = <T extends object>(list: T, key: unknown): key is keyof T => typeof key === "string" && Object.hasOwn(list, key);

// ---- Who it reaches

export const REACH = {
  self: { label: "Yourself", for: "yourself", share: 0.9 },
  ally: { label: "One ally", for: "one ally", share: 1 },
  both: { label: "Yourself and one ally", for: "yourself and one ally", share: 0.6 },
  pick: { label: "Two allies", for: "two allies", share: 0.6 },
  all: { label: "Everybody on your side", for: "everybody on your side", share: 0.4 },
  worst: { label: "Whoever is hurt the most", for: "whoever on your side is hurt the most", share: 0.85 },
} as const;
export type ReachKey = keyof typeof REACH;
export const REACH_KEYS = Object.keys(REACH) as [ReachKey, ...ReachKey[]];

// ---- What it does

type Kind = {
  label: string;
  /** In one line, for somebody who is choosing. */
  does: string;
  /** What it does to whoever it reaches, for the sentence on the sheet. */
  verb: string;
  reach: readonly ReachKey[];
  /** How many turns or rounds it may last, and the share of its strength it has for each of them. */
  lasts?: Readonly<Record<number, number>>;
  /** What one that does not last is worth. */
  share?: number;
  minCost: number;
  minCooldown: number;
  /** It is only any use with somebody else there. */
  team?: true;
  /** The attribute makes no difference. */
  flat?: true;
};
export const SUPPORT = {
  mend: { label: "Mend", does: "Gives HP back at once.", verb: "Mends", share: 0.8, reach: ["self", "ally", "both", "pick", "all", "worst"], minCost: 5, minCooldown: 1 },
  regrow: { label: "Regeneration", does: "Gives HP back bit by bit, at the start of each of their turns.", verb: "Regenerates", lasts: { 2: 0.45, 3: 0.35, 4: 0.3 }, reach: ["self", "ally", "both", "pick", "all", "worst"], minCost: 5, minCooldown: 2 },
  shield: { label: "Shield", does: "Something in front of them that takes the damage first.", verb: "Shields", lasts: { 1: 1.1, 2: 0.9, 3: 0.75 }, reach: ["self", "ally", "both", "pick", "all", "worst"], minCost: 6, minCooldown: 2 },
  cleanse: { label: "Cleanse", does: "Takes away what hits have left behind: fire, poison, stuns, curses.", verb: "Cleanses", reach: ["self", "ally", "both", "pick", "all"], minCost: 4, minCooldown: 1, flat: true },
  absorb: { label: "Absorb", does: "The next hit lands, and then comes back to them as HP.", verb: "Readies", lasts: { 1: 1.5, 2: 1.25, 3: 1.05 }, reach: ["self", "ally"], minCost: 6, minCooldown: 2 },
  haven: { label: "Sanctuary", does: "A safe place. Everybody on your side gets HP back at the start of every round.", verb: "Shelters", lasts: { 2: 0.3, 3: 0.22, 4: 0.18 }, reach: ["all"], minCost: 8, minCooldown: 4 },
  sacrifice: { label: "Sacrifice", does: `Gives up ${percent(RULES.sacrificeShare)} of the HP you have left to heal somebody else, with a little more on top.`, verb: "Gives HP to", share: 0.35, reach: ["ally", "worst"], minCost: 2, minCooldown: 1, team: true },
  revive: { label: "Revive", does: "Brings back somebody who is down. Once in a fight for each person.", verb: "Brings back", share: 1, reach: ["ally"], minCost: 10, minCooldown: 4, team: true },
  guard: { label: "Bodyguard", does: "You watch over somebody, and take the next hit that is meant for them. You can do other things while you wait.", verb: "Watches over", lasts: { 1: 0.45, 2: 0.35, 3: 0.3 }, reach: ["ally"], minCost: 4, minCooldown: 2, team: true },
} as const satisfies Record<string, Kind>;
export type SupportKind = keyof typeof SUPPORT;
export const SUPPORT_KINDS = Object.keys(SUPPORT) as [SupportKind, ...SupportKind[]];
export const kindOf = (key: SupportKind): Kind => SUPPORT[key];
/** The lengths a kind can have, shortest first. Empty for one that is over at once. */
export const lengthsOf = (kind: SupportKind) => Object.keys(kindOf(kind).lasts ?? {}).map(Number);
export const MOST_TURNS = 4;
/** How much of its strength a move of this kind and length is worth, before who it reaches comes in. */
export const shareOf = (kind: SupportKind, lasts: number | null) => kindOf(kind).lasts?.[lasts ?? 0] ?? kindOf(kind).share ?? 1;

// ---- The one twist it may have

type Twist = {
  label: string;
  does: string;
  /** Energy on top of its own cost. */
  price: number;
  for: readonly SupportKind[];
  /** What it multiplies by when its moment comes. */
  when?: { on: "target" | "self"; under?: number; full?: true; by: number };
};
const half = "Half as much again";
export const TWISTS = {
  triage: { label: "Triage", does: `${half} for somebody with less than half of their HP.`, price: 4, for: ["mend"], when: { on: "target", under: 0.5, by: 1.5 } },
  lastHope: { label: "Last hope", does: "Three quarters more for somebody with less than a quarter of their HP.", price: 6, for: ["mend"], when: { on: "target", under: 0.25, by: 1.75 } },
  defiant: { label: "Defiant", does: `${half} while you have less than half of your own HP.`, price: 3, for: ["mend", "shield"], when: { on: "self", under: 0.5, by: 1.5 } },
  steady: { label: "Steady hands", does: `${half} while you are unhurt yourself.`, price: 5, for: ["mend", "shield"], when: { on: "self", full: true, by: 1.5 } },
  overflowing: { label: "Overflowing", does: "Half of what they have no room for becomes a shield, for two turns.", price: 3, for: ["mend"] },
  blessing: { label: "Blessing", does: STATUS.blessed.does.replace("For three turns, everything", "Also blesses them: for three turns, everything"), price: 4, for: ["mend", "shield", "cleanse", "revive"] },
  focused: { label: "Focused", does: `A third more every time. A hit for ${percent(RULES.breaksFocus)} of your own full HP ends it.`, price: 3, for: ["regrow", "haven"] },
  thorough: { label: "Thorough", does: "Takes away everything, however much there is.", price: 5, for: ["cleanse"] },
} as const satisfies Record<string, Twist>;
export type TwistKey = keyof typeof TWISTS;
export const TWIST_KEYS = Object.keys(TWISTS) as [TwistKey, ...TwistKey[]];
export const isSupportKind = (key: unknown): key is SupportKind => own(SUPPORT, key);
export const isTwist = (key: unknown): key is TwistKey => own(TWISTS, key);
export const twistOf = (key: TwistKey | null | undefined): Twist | null => (key ? TWISTS[key] : null);
export const twistsFor = (kind: SupportKind) => TWIST_KEYS.filter((key) => twistOf(key)!.for.includes(kind));

function percent(share: number) {
  return share === 0.25 ? "a quarter" : share === 0.125 ? "an eighth" : share === 0.2 ? "a fifth" : `${Math.round(share * 100)}%`;
}

// ---- One move

/** How a sheet holds support: four columns of their own, next to everything an attack has too. */
export type SupportFields = { support?: string | null; reach?: string | null; lasts?: number | null; twist?: string | null };

export type Support = { kind: SupportKind; reach: ReachKey; /** Turns or rounds, or null for a kind that is over at once. */ lasts: number | null; twist: TwistKey | null };

/** Support as the database holds it, checked. Something that no longer exists comes back as the nearest thing that does. */
export function readSupport(a: SupportFields): Support | null {
  if (!own(SUPPORT, a.support)) return null;
  const kind = a.support;
  const { reach } = kindOf(kind);
  const lengths = lengthsOf(kind);
  return {
    kind,
    reach: reach.includes(a.reach as ReachKey) ? (a.reach as ReachKey) : reach[0],
    lasts: lengths.length === 0 ? null : lengths.includes(a.lasts ?? 0) ? a.lasts! : lengths[Math.min(1, lengths.length - 1)],
    twist: isTwist(a.twist) && twistOf(a.twist)!.for.includes(kind) ? a.twist : null,
  };
}

/** The same four columns, checked, and empty on anything that is not a support move. */
export function supportFields(a: SupportFields & { type?: string }): { support: SupportKind | null; reach: ReachKey | null; lasts: number | null; twist: TwistKey | null } {
  const s = a.type && a.type !== "SUPPORT" ? null : readSupport(a);
  return { support: s?.kind ?? null, reach: s?.reach ?? null, lasts: s?.lasts ?? null, twist: s?.twist ?? null };
}

/** Everything about an ability that is not its name, its price or its attribute, as the database holds it. */
export const readMove = (a: Parameters<typeof readMake>[0] & SupportFields & { type: string }) => ({ ...readMake(a), ...supportFields(a) });

/** What can be cleansed: everything that is not a gift. */
export const BAD = STATUS_KEYS.filter((key) => !isGood(key)) as StatusKey[];
/** How many things a cleanse takes away. More energy and a longer wait take away more. */
export const cleanses = (power: number, twist: TwistKey | null) => (twist === "thorough" ? BAD.length : Math.min(4, 1 + Math.floor(power / 10)));
