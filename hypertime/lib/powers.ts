import type { AttributeKey } from "./attributes";
import { nameKey } from "./names";
import { RULES } from "./rules";

/**
 * What powers are made of: damage types, what a hit can leave behind, weaknesses and resistances.
 * Every list here is closed, and the database only ever stores the keys.
 */

const own = <T extends object>(list: T, key: unknown): key is keyof T => typeof key === "string" && Object.hasOwn(list, key);

// ---- Damage types

export const DAMAGE = {
  kinetic: { label: "Kinetic", does: "Fists, blades, bullets, blasts", emoji: "👊" },
  heat: { label: "Heat", does: "Fire, plasma, lasers, the sun", emoji: "🔥" },
  cold: { label: "Cold", does: "Ice, frost, freezing air", emoji: "❄️" },
  electric: { label: "Electric", does: "Lightning, shocks, EMPs", emoji: "⚡" },
  radiation: { label: "Radiation", does: "Cosmic rays, gamma, holy light", emoji: "☢️" },
  sonic: { label: "Sonic", does: "Screams, shockwaves, vibration", emoji: "🔊" },
  biological: { label: "Biological", does: "Venom, toxins, disease", emoji: "☣️" },
  environmental: { label: "Environmental", does: "Vacuum, pressure, drowning, gravity", emoji: "🌪️" },
  mental: { label: "Mental", does: "Telepathy, illusions, fear", emoji: "🧠" },
  magical: { label: "Magical", does: "Spells, curses, hellfire", emoji: "✨" },
} as const;
export type DamageType = keyof typeof DAMAGE;
export const DAMAGE_KEYS = Object.keys(DAMAGE) as [DamageType, ...DamageType[]];
export const isDamageType = (key: unknown): key is DamageType => own(DAMAGE, key);

/** A strong mind keeps out telepathy and spells. A strong body keeps out everything else. */
export const guardedBy = (type: DamageType | null): Extract<AttributeKey, "durability" | "intelligence"> => (type === "mental" || type === "magical" ? "intelligence" : "durability");

// ---- What a hit can leave behind

export const STATUS = {
  burning: { label: "Burning", turns: 2, does: "Takes a fifth of the hit again at the start of two turns." },
  bleeding: { label: "Bleeding", turns: 3, does: "Takes a tenth of the hit again at the start of three turns. Adds up, three times at most." },
  poisoned: { label: "Poisoned", turns: 3, does: "Takes a tenth of the hit again at the start of three turns, and defending restores a quarter less energy." },
  frozen: { label: "Frozen", turns: 2, does: "Loses a turn. Kinetic hits do a quarter more until they move again." },
  stunned: { label: "Stunned", turns: 2, does: "Loses a turn." },
  blinded: { label: "Blinded", turns: 2, does: "For two turns, finds no openings, and cannot use precise attacks or support a chosen ally." },
  deafened: { label: "Deafened", turns: 2, does: "For two turns, has 10 less Speed and cannot use sonic attacks." },
  restrained: { label: "Restrained", turns: 2, does: "Until after your next turn, their Speed counts for nothing, and they cannot step in front of anybody." },
  weakened: { label: "Weakened", turns: 2, does: "For two turns, hits a quarter less hard." },
  exposed: { label: "Exposed", turns: 2, does: "Until after your next turn, has half their guard, and resistances count 25 points less." },
  suppressed: { label: "Suppressed", turns: 1, does: "For one turn, cannot use anything that comes from gear." },
  low: { label: "Brought low", turns: 2, does: "For two turns, counts as a step smaller to anybody below them. Two steps, if it was something that shuts them down." },
  necrotic: { label: "Necrotic", turns: 3, does: "For three turns, everything that heals them does half as much." },
  cursed: { label: "Cursed", turns: 2, does: "For two turns, nothing heals them." },
  regenerating: { label: "Regenerating", turns: 3, good: true, does: "Gets HP back at the start of each turn." },
  shielded: { label: "Shielded", turns: 2, good: true, does: "Damage hits the shield before it hits them. What an attack leaves behind still gets through." },
  absorbing: { label: "Absorbing", turns: 2, good: true, does: "The next hit lands, and then comes back to them as HP." },
  prepared: { label: "Prepared", turns: 999, good: true, does: "Their next attack counts in full against anybody bigger, with half their Intelligence on top." },
  blessed: { label: "Blessed", turns: 3, good: true, does: "For three turns, everything that heals them does a quarter more." },
} as const satisfies Record<string, { label: string; turns: number; does: string; good?: true }>;
export type StatusKey = keyof typeof STATUS;
export const STATUS_KEYS = Object.keys(STATUS) as StatusKey[];
/** Something an ally gave them, rather than something they suffer from. */
export const isGood = (key: StatusKey) => "good" in STATUS[key];
/** One thing somebody is carrying around from a move. `tick` is the HP it takes at the start of each turn. */
export type Status = {
  key: StatusKey;
  turns: number;
  tick?: number;
  stacks?: number;
  /** Has yet to cost them the turn it costs. */
  fresh?: boolean;
  /** Regenerating: the HP it gives back at the start of each turn. */
  heal?: number;
  /** Shielded: what is left of it, and what it began with. Absorbing: how much of a hit can come back. */
  hp?: number;
  full?: number;
  /** Brought low: how far, in tenths of a step. */
  down?: number;
  /** Whoever gave it to them. */
  by?: string;
  /** That takes their concentration, so a heavy hit on them ends it. */
  focused?: boolean;
};

export const TICK_SHARE: Partial<Record<StatusKey, number>> = { burning: 0.2, bleeding: 0.1, poisoned: 0.1 };
const MAX_STACKS = 3;
export const costsTurn = (key: StatusKey) => key === "stunned" || key === "frozen";
export const has = (statuses: Status[] | undefined, key: StatusKey) => Boolean(statuses?.some((s) => s.key === key));

/** Puts a new status with the ones already there. Somebody who has just lost a turn cannot lose the next one too. */
export function afflict(statuses: Status[], key: StatusKey, damage: number): Status[] {
  if (costsTurn(key) && statuses.some((s) => costsTurn(s.key))) return statuses;
  const share = TICK_SHARE[key];
  const next: Status = { key, turns: STATUS[key].turns, ...(share && { tick: Math.max(1, Math.round(damage * share)) }), ...(costsTurn(key) && { fresh: true }) };
  const was = statuses.find((s) => s.key === key);
  if (was && key === "bleeding") {
    const stacks = was.stacks ?? 1;
    next.stacks = Math.min(MAX_STACKS, stacks + 1);
    next.tick = stacks < MAX_STACKS ? was.tick! + next.tick! : was.tick;
  } else if (was?.tick && next.tick) next.tick = Math.max(was.tick, next.tick);
  return [...statuses.filter((s) => s.key !== key), next];
}

/** Puts something good on somebody. A second one never adds up: the better of the two counts, for the longer of the two. */
export function bestow(statuses: Status[], next: Status): Status[] {
  const worth = (s: Status) => s.heal ?? s.hp ?? 0;
  const was = statuses.find((s) => s.key === next.key);
  const better = was && worth(was) > worth(next) ? was : next;
  return [...statuses.filter((s) => s !== was), { ...better, turns: Math.max(was?.turns ?? 0, next.turns) }];
}
/** In a word or two, with its number, for the marks under somebody's name. */
export function statusName(s: Status): string {
  const { label } = STATUS[s.key];
  if (s.key === "shielded") return `Shield ${s.hp ?? 0}`;
  if (s.key === "regenerating") return `Regeneration +${s.heal ?? 0}`;
  if (s.key === "absorbing") return `Absorbs up to ${s.hp ?? 0}`;
  if (s.key === "blessed") return "Blessed, +25% healing";
  if (s.key === "necrotic") return "Necrotic, −50% healing";
  if (s.key === "cursed") return "Cursed, no healing";
  return (s.stacks ?? 1) > 1 ? `${label} × ${s.stacks}` : label;
}

// ---- The one extra an attack may have

type Extra = {
  label: string;
  does: string;
  /** Energy on top of the ability's own cost. It adds nothing to the hit. */
  price: (cost: number) => number;
  leaves?: StatusKey;
  /** Only attacks of these damage types can do it. */
  only?: readonly DamageType[];
  minCooldown?: number;
  pierce?: number;
  minCost?: number;
};
const flat = (energy: number) => () => energy;
const share = (part: number) => (cost: number) => Math.ceil(cost * part);
const leaves = (key: StatusKey, energy: number, more: Partial<Extra> = {}): Extra => ({ label: STATUS[key].label, does: STATUS[key].does, leaves: key, price: flat(energy), ...more });

export const EXTRAS = {
  burning: leaves("burning", 5, { only: ["heat"] }),
  bleeding: leaves("bleeding", 4, { only: ["kinetic"] }),
  poisoned: leaves("poisoned", 4, { only: ["biological"] }),
  frozen: leaves("frozen", 12, { only: ["cold"], minCooldown: 5 }),
  stunned: leaves("stunned", 11, { minCooldown: 5 }),
  blinded: leaves("blinded", 3),
  deafened: leaves("deafened", 3, { only: ["sonic"] }),
  restrained: leaves("restrained", 4),
  weakened: leaves("weakened", 5),
  exposed: leaves("exposed", 4),
  necrotic: leaves("necrotic", 4, { only: ["biological", "radiation", "magical"] }),
  cursed: leaves("cursed", 7, { only: ["magical"], minCooldown: 3 }),
  sweeping: { label: "Sweeping", does: `In a team fight it hits everybody on the other side, each for ${Math.round(RULES.sweepHit * 100)}% of the attack. Against one it is an ordinary hit.`, price: share(0.5), minCooldown: 3 },
  precise: { label: "Precise", does: "Slips past a raised guard. Cannot be used while blinded.", price: flat(2) },
  draining: { label: "Draining", does: "Heals you for a third of the damage it does.", price: flat(6) },
  pierce25: { label: "Piercing", does: "Resistances count 25 points less.", price: share(0.25), pierce: 25 },
  pierce50: { label: "Armor-piercing", does: "Resistances count 50 points less.", price: share(0.5), pierce: 50 },
  breaker: { label: "Immunity breaker", does: "Gets through an immunity, for half the damage.", price: share(1) },
  equalizer: { label: "Equalizer", does: "Made for somebody bigger. Counts in full, however far above them the other one is. Only for characters below Herald, and only one on a sheet.", price: share(0.5), minCooldown: 3 },
  ultimate: { label: "Ultimate", does: `Once in a fight, with ${RULES.ultimatePower} more power. Costs at least ${RULES.ultimateCost} energy.`, price: flat(0), minCost: RULES.ultimateCost },
} as const satisfies Record<string, Extra>;
export type ExtraKey = keyof typeof EXTRAS;
export const EXTRA_KEYS = Object.keys(EXTRAS) as [ExtraKey, ...ExtraKey[]];
export const isExtra = (key: unknown): key is ExtraKey => own(EXTRAS, key);
export const extraOf = (key: ExtraKey | null | undefined): Extra | null => (key ? EXTRAS[key] : null);
/** Whether an attack of this damage type can have this extra. */
export const extraSuits = (key: ExtraKey | null | undefined, type: DamageType | null) => {
  const only = extraOf(key)?.only;
  return !only || (type !== null && only.includes(type));
};
export const extrasFor = (type: DamageType) => EXTRA_KEYS.filter((key) => extraSuits(key, type));

// ---- Where a power comes from

export const ORIGINS = {
  innate: { label: "Innate", does: "Part of them. Nothing can switch it off." },
  gear: { label: "Gear", does: "From a ring, a suit or a device. The right source can switch it off." },
} as const;
export type Origin = keyof typeof ORIGINS;
export const ORIGIN_KEYS = Object.keys(ORIGINS) as [Origin, ...Origin[]];

// ---- Weaknesses

export const DRAWBACKS = {
  drain: { label: "Burns through energy", does: "Loses a tenth of their full energy at the start of every turn." },
  fuel: { label: "Runs on fuel", does: `Every ability costs ${RULES.fuelCost} more energy.` },
  recharge: { label: "Has to recharge", does: "Can never use abilities two turns in a row." },
} as const;
export type Drawback = keyof typeof DRAWBACKS;
export const DRAWBACK_KEYS = Object.keys(DRAWBACKS) as [Drawback, ...Drawback[]];

export type Weakness =
  | { kind: "broad"; type: DamageType; why: string }
  | { kind: "specific"; source: string; why: string }
  | { kind: "suppress"; source: string; why: string }
  | { kind: "drawback"; drawback: Drawback; why: string };
export type WeaknessKind = Weakness["kind"];

export const WEAKNESS_KINDS: Record<WeaknessKind, { label: string; does: string }> = {
  broad: { label: "A damage type", does: `Hits of that type do ${percent(RULES.broadWeakness)} more to them.` },
  specific: { label: "One particular thing", does: `Attacks made of it do ${percent(RULES.specificWeakness)} more to them.` },
  suppress: { label: "Something that shuts them down", does: "Attacks made of it get past every resistance that comes from gear, and switch their gear off for a turn." },
  drawback: { label: "A limit on their power", does: "Something they always have to work around." },
};

function percent(multiplier: number) {
  return `${Math.round((multiplier - 1) * 100)}%`;
}

export const drawbackOf = (weaknesses: Weakness[] | undefined) => weaknesses?.find((w) => w.kind === "drawback")?.drawback ?? null;

export function weaknessLine(w: Weakness): string {
  if (w.kind === "broad") return `Weak to ${DAMAGE[w.type].label.toLowerCase()} damage, which does ${percent(RULES.broadWeakness)} more`;
  if (w.kind === "specific") return `Weak to ${w.source}, which does ${percent(RULES.specificWeakness)} more`;
  if (w.kind === "suppress") return `Shut down by ${w.source}`;
  return `${DRAWBACKS[w.drawback].label}. ${DRAWBACKS[w.drawback].does}`;
}

/** In a word or two, for lists. */
export const weaknessName = (w: Weakness) => (w.kind === "broad" ? DAMAGE[w.type].label : w.kind === "drawback" ? DRAWBACKS[w.drawback].label : w.source);

/** Two sets of weaknesses are the same when the rules are, whatever the story behind them says. */
export const weaknessKey = (list: Weakness[]) =>
  list
    .map((w) => [w.kind, w.kind === "broad" ? w.type : w.kind === "drawback" ? w.drawback : nameKey(w.source)].join(":"))
    .sort()
    .join(" ");

// ---- Resistances and immunity

export type Resistance = { type: DamageType; tier: "minor" | "major"; origin: Origin; /** Chosen on the sheet, or bought. */ from: "sheet" | "shop" };
export type Immunity = { kind: "type"; type: DamageType } | { kind: "source"; source: string };

export const resists = (r: Resistance) => (r.tier === "major" ? RULES.majorResistance : RULES.minorResistance);
export const resistanceLine = (r: Resistance) => `${r.tier === "major" ? "Major" : "Minor"} resistance to ${DAMAGE[r.type].label.toLowerCase()} damage, which does ${Math.round(resists(r) * 100)}% less${r.origin === "gear" ? ". From gear" : ""}`;
export const immunityLine = (i: Immunity) => (i.kind === "type" ? `Immune to ${DAMAGE[i.type].label.toLowerCase()} damage` : `No longer shut down by ${i.source}`);

/** Why this character cannot buy a second resistance (1) or raise theirs to major (2), or null. */
export function cannotResist(held: Resistance[], step: number): string | null {
  if (held.length === 0) return "Edit the sheet and choose their free resistance first";
  if (held.some((r) => r.tier === "major")) return "Has a major resistance, which is the most there is";
  if (held.length > 1) return "Has two resistances, which is the most there is";
  return step === 1 || step === 2 ? null : "Not for sale";
}

/** Why these two cannot go together, or null. */
export function clash(weaknesses: Weakness[], resisted: DamageType): string | null {
  return weaknesses.some((w) => w.kind === "broad" && w.type === resisted) ? `Nobody can be weak to ${DAMAGE[resisted].label.toLowerCase()} damage and resist it too.` : null;
}

// ---- Reading what the database holds

const list = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);
export const readWeaknesses = (value: unknown): Weakness[] =>
  list(value).filter((w) => (w.kind === "broad" ? isDamageType(w.type) : w.kind === "drawback" ? own(DRAWBACKS, w.drawback) : (w.kind === "specific" || w.kind === "suppress") && typeof w.source === "string")) as unknown as Weakness[];
export const readResistances = (value: unknown): Resistance[] => list(value).filter((r) => isDamageType(r.type) && own(ORIGINS, r.origin)) as unknown as Resistance[];
/** Something that stays until it is used has no turns to count. */
export const staysOn = (s: { turns: number }) => s.turns >= 99;
export const readStatuses = (value: unknown): Status[] => list(value).filter((s) => own(STATUS, s.key) && Number(s.turns) > 0) as unknown as Status[];

type Held = { weaknesses: unknown; resistances: unknown; immunities?: { kind: string; subject: string; weakness: string; weaknessReason: string }[] };
/** Everything that changes how hits land on this character. `immunities` are the ones in force, and each brings the weakness it cost. */
export function powersOf(c: Held): { weaknesses: Weakness[]; resistances: Resistance[]; immunity: Immunity | null } {
  const [held] = c.immunities ?? [];
  const immunity: Immunity | null = !held ? null : held.kind === "source" ? { kind: "source", source: held.subject } : isDamageType(held.subject) ? { kind: "type", type: held.subject } : null;
  return { weaknesses: [...readWeaknesses(c.weaknesses), ...(immunity ? [{ kind: "specific" as const, source: held.weakness, why: held.weaknessReason }] : [])], resistances: readResistances(c.resistances), immunity };
}

/** An ability's columns, checked. */
export const readMake = (a: { damageType: string | null; extra: string | null; origin: string; sources: string[] }) => ({
  damageType: isDamageType(a.damageType) ? a.damageType : null,
  extra: isExtra(a.extra) ? a.extra : null,
  origin: (own(ORIGINS, a.origin) ? a.origin : "innate") as Origin,
  sources: a.sources,
});

/** Offered while typing, so people write the same thing the same way. Anything else is fine too. */
export const COMMON_SOURCES = ["Kryptonite", "Red sunlight", "Yellow light", "Green light", "Fire", "Water", "Wood", "Lead", "Silver", "Cold iron", "Nth metal", "Holy light", "Darkness", "Sound", "Magic", "Lightning"];
