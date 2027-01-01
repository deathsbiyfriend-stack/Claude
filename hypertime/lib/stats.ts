import { ATTRIBUTES, ATTRIBUTE_KEYS, type AttributeKey, type StatBlock } from "./attributes";
import { nameKey } from "./names";
import { DAMAGE, extraOf, guardedBy, has, resists, type DamageType, type ExtraKey, type Immunity, type Origin, type Resistance, type Status, type Weakness } from "./powers";
import { RULES, type GuardRules } from "./rules";
import { crossGap, type Found, type GapLog, type Sized } from "./scale/gap";
import { SCALE, type Effort } from "./scale/rules";
import { twistOf, type Support } from "./support";

export type Rank = {
  rankName: string;
  minTotal: number;
  maxTotal: number | null;
  hpBonus: number;
  attackBonus: number;
  order: number;
};

export type AbilitySpec = {
  id: string;
  name: string;
  type: "ACTIVE" | "SUPPORT" | "PASSIVE" | "TRAVEL";
  attribute: AttributeKey;
  cost: number;
  cooldown: number;
  /** Null on abilities from before there were damage types. Weaknesses and resistances leave those alone. */
  damageType: DamageType | null;
  extra: ExtraKey | null;
  origin: Origin;
  /** What it is made of, such as Kryptonite. Finds the weaknesses that name it. */
  sources: string[];
  /** What a support move does and for whom. Attacks have none. */
  support?: Support | null;
};
/** Attacks and support moves: everything that takes a turn and energy. They share the same places on a sheet. */
export const isMove = (a: Pick<AbilitySpec, "type">) => a.type === "ACTIVE" || a.type === "SUPPORT";
export const isSupport = (a: AbilitySpec): a is AbilitySpec & { support: Support } => a.type === "SUPPORT" && Boolean(a.support);

export const DEFAULT_RANKS: Rank[] = [
  { rankName: "Epic", minTotal: 0, maxTotal: 99, hpBonus: 80, attackBonus: 8, order: 1 },
  { rankName: "Legendary", minTotal: 100, maxTotal: 199, hpBonus: 90, attackBonus: 9, order: 2 },
  { rankName: "Mythological", minTotal: 200, maxTotal: 299, hpBonus: 100, attackBonus: 10, order: 3 },
  { rankName: "Veteran", minTotal: 300, maxTotal: 399, hpBonus: 120, attackBonus: 12, order: 4 },
  { rankName: "Champion", minTotal: 400, maxTotal: 499, hpBonus: 130, attackBonus: 13, order: 5 },
  { rankName: "Divine", minTotal: 500, maxTotal: 599, hpBonus: 140, attackBonus: 14, order: 6 },
  { rankName: "Titanic", minTotal: 600, maxTotal: null, hpBonus: 200, attackBonus: 20, order: 7 },
];

export function calculateTotal(stats: StatBlock): number {
  return ATTRIBUTE_KEYS.reduce((sum, key) => sum + stats[key], 0);
}

export function getRank(total: number, thresholds: Rank[]): Rank {
  const sorted = [...thresholds].sort((a, b) => a.minTotal - b.minTotal);
  if (sorted.length === 0) throw new Error("No rank thresholds are set up. Run `npm run db:seed`.");
  let current = sorted[0];
  for (const rank of sorted) if (total >= rank.minTotal) current = rank;
  return current;
}

export function getNextRank(total: number, thresholds: Rank[]): Rank | null {
  const current = getRank(total, thresholds);
  return [...thresholds].sort((a, b) => a.minTotal - b.minTotal).find((r) => r.minTotal > current.minTotal) ?? null;
}

/**
 * Where a rank-up takes a character: the next rank, and the total they arrive with.
 * Points trained since the last rank-up come along on top. The first rank has none, because everybody starts there with their points already spent.
 */
export function rankUp(total: number, thresholds: Rank[]): { next: Rank; target: number } | null {
  const current = getRank(total, thresholds);
  const next = getNextRank(total, thresholds);
  if (!next) return null;
  const trained = thresholds.some((r) => r.minTotal < current.minTotal) ? total - current.minTotal : 0;
  const after = getNextRank(next.minTotal, thresholds);
  return { next, target: Math.min(Math.max(next.minTotal + trained, total + RULES.rankUpLeast), after ? after.minTotal - 1 : Infinity) };
}

/** Why a character cannot be trained by this much, or null. Training works inside a rank. Only a rank-up crosses into the next one. */
export function trainingProblem(name: string, total: number, points: number, thresholds: Rank[]): string | null {
  const next = getNextRank(total, thresholds);
  if (!next || total + points < next.minTotal) return null;
  return `${name} has gone as far as training takes them as ${getRank(total, thresholds).rankName}. Ranking up to ${next.rankName} makes room for more`;
}

export type Slot = "ACTIVE" | "PASSIVE" | "TRAVEL";
/** Whose place on the sheet an ability takes. A support move takes one that an attack could have had. */
export const slotOf = (type: AbilitySpec["type"]): Slot => (type === "SUPPORT" ? "ACTIVE" : type);
export type AbilityLimits = Record<Slot, number>;
/** How many abilities of each kind a character of this rank has room for. */
export const abilityLimits = (rankOrder: number): AbilityLimits => ({
  ACTIVE: RULES.maxActive + (rankOrder >= RULES.extraActiveRank ? 1 : 0),
  PASSIVE: RULES.maxPassive + (rankOrder >= RULES.extraPassiveRank ? 1 : 0),
  TRAVEL: RULES.maxTravel,
});
/** The most anybody can ever have, whatever their rank. */
export const MOST_ABILITIES = abilityLimits(Infinity);

/** Highest value one attribute may have when a character is submitted. */
export function attributeCeiling(pointCap: number): number {
  return Math.floor(pointCap * RULES.attributeMaxShare);
}

/**
 * What fills a bar completely when several characters are shown together. One character far above the
 * rest, such as one an admin made unbeatable, fills theirs instead of flattening everyone else's.
 */
export function sharedScale(sheets: (StatBlock | null)[]): number {
  const best = sheets.flatMap((s) => (s ? [Math.max(...ATTRIBUTE_KEYS.map((k) => s[k]))] : [])).sort((a, b) => a - b);
  const middle = best[Math.floor((best.length - 1) / 2)] ?? 0;
  return Math.max(40, Math.min(best.at(-1) ?? 0, middle * 2.5));
}

/** Passives do not raise HP. They already thicken guard, and counting them twice made tanks unbeatable. */
export function maxHp(stats: StatBlock, rank: Rank): number {
  return stats.durability * RULES.hpPerDurability + rank.hpBonus;
}

export function maxEnergy(stats: StatBlock, abilities: AbilitySpec[] = []): number {
  return effective(stats, "energy", abilities);
}

export function passiveBonus(attribute: AttributeKey, abilities: AbilitySpec[]): number {
  return abilities.filter((a) => a.type === "PASSIVE" && a.attribute === attribute).length * RULES.passiveBonus;
}

export function effective(stats: StatBlock, attribute: AttributeKey, abilities: AbilitySpec[] = []): number {
  return stats[attribute] + passiveBonus(attribute, abilities);
}

export function abilityPower(ability: Pick<AbilitySpec, "cost" | "cooldown"> & { extra?: ExtraKey | null }): number {
  return ability.cost + ability.cooldown * RULES.powerPerCooldown + (ability.extra === "ultimate" ? RULES.ultimatePower : 0);
}

/** What using it takes out of the pool: its own cost, the price of its extra, and more for somebody who runs on fuel. */
export function energyCost(ability: Pick<AbilitySpec, "cost"> & { extra?: ExtraKey | null; support?: Support | null }, weaknesses: Weakness[] = []): number {
  const fuel = weaknesses.some((w) => w.kind === "drawback" && w.drawback === "fuel") ? RULES.fuelCost : 0;
  return ability.cost + (extraOf(ability.extra)?.price(ability.cost) ?? 0) + (twistOf(ability.support?.twist)?.price ?? 0) + fuel;
}

/** Something that made a hit do more or less than the attack alone. */
export type Change = { kind: "weakened" | "weak" | "frozen" | "immune" | "broke" | "suppressed" | "resisted" | "pierced" | "spot" | "arena" | "calm" | "rage" | "wide" | "spotlight" | "gambit"; label: string; /** What the hit was multiplied by, or null when it changed something else. */ by: number | null };

export type AttackLog = {
  attribute: AttributeKey;
  attributeLabel: string;
  attributeValue: number;
  attackBonus: number;
  power: number;
  /** Half the attacker's Speed lead, or 0 when they are not faster. */
  speedEdge: number;
  attack: number;
  durability: number;
  /** Guard removed by the attacker's Intelligence. Never more than the guard itself. */
  opening: number;
  guard: number;
  defending: boolean;
  damage: number;
  /** Everything from here on is missing on turns from before there were damage types. */
  type?: DamageType | null;
  guardedBy?: "durability" | "intelligence";
  /** In the order they happened. */
  changes?: Change[];
  /** The attack once the changes are in, before guard. */
  force?: number;
  /** What a plan added to the attack. Only there when there was one. */
  plan?: number;
  /** What the difference in size did to it. Missing when there was none, and on turns from before there were scales. */
  gap?: GapLog;
};

export type AttackSide = { stats: StatBlock; rank: Rank; abilities: AbilitySpec[]; defending?: boolean; weaknesses?: Weakness[]; resistances?: Resistance[]; immunity?: Immunity | null; statuses?: Status[] } & Sized;

/** Speed as it counts right now. */
export function liveSpeed(side: AttackSide): number {
  if (has(side.statuses, "restrained")) return 0;
  return Math.max(0, effective(side.stats, "speed", side.abilities) - (has(side.statuses, "deafened") ? RULES.deafenedSpeed : 0));
}

/** Whether one of these sources switches this character off. An immunity to that source ends it for good. */
export const shutDownBy = (side: AttackSide, sources: string[]) =>
  side.weaknesses?.find((w) => w.kind === "suppress" && sources.some((s) => nameKey(s) === nameKey(w.source)) && !(side.immunity?.kind === "source" && nameKey(side.immunity.source) === nameKey(w.source))) as Extract<Weakness, { kind: "suppress" }> | undefined;

/** What they cannot stand in this attack, the most particular first. */
export function weakTo(defender: AttackSide, sources: string[], type: DamageType | null): Found {
  const named = defender.weaknesses?.find((w) => w.kind === "specific" && sources.some((s) => nameKey(s) === nameKey(w.source))) as Extract<Weakness, { kind: "specific" }> | undefined;
  if (named) return { kind: "specific", label: named.source };
  const shut = shutDownBy(defender, sources);
  if (shut) return { kind: "suppress", label: shut.source };
  return type && defender.weaknesses?.some((w) => w.kind === "broad" && w.type === type) ? { kind: "broad", label: DAMAGE[type].label } : null;
}

/** What a boss fight adds to a hit: a weak point, the place it happens in, a Nemesis at breaking point. A duel has none of it. */
export type Field = { /** These share the limit weaknesses have. */ more?: Change[]; /** These do not. */ also?: Change[]; /** Guard is multiplied by this. */ guard?: number; /** Nobody finds an opening here. */ noOpenings?: boolean };

/** Everything about the two of them that makes this hit do more or less, in the order it counts. */
function changesTo(attacker: AttackSide, defender: AttackSide, ability: AbilitySpec | undefined, type: DamageType | null, field: Field): Change[] {
  const changes: Change[] = [];
  const sources = ability?.sources ?? [];
  const extra = extraOf(ability?.extra);
  if (has(attacker.statuses, "weakened")) changes.push({ kind: "weakened", label: "Weakened", by: RULES.weakenedHit });
  if (type && defender.immunity?.kind === "type" && defender.immunity.type === type) {
    if (ability?.extra !== "breaker") return [...changes, { kind: "immune", label: `Immune to ${DAMAGE[type].label.toLowerCase()}`, by: 0 }];
    changes.push({ kind: "broke", label: "Broke through the immunity", by: 0.5 });
  }

  let room: number = RULES.maxAmplify;
  const more = (kind: Change["kind"], label: string, by: number) => {
    const allowed = Math.min(by, room);
    room /= allowed;
    if (allowed > 1) changes.push({ kind, label, by: allowed });
  };
  for (const w of defender.weaknesses ?? []) {
    if (w.kind === "broad" && w.type === type) more("weak", `Weak to ${DAMAGE[type].label.toLowerCase()}`, RULES.broadWeakness);
    if (w.kind === "specific" && sources.some((s) => nameKey(s) === nameKey(w.source))) more("weak", `Weak to ${w.source}`, RULES.specificWeakness);
  }
  if (type === "kinetic" && has(defender.statuses, "frozen")) more("frozen", "Frozen solid", RULES.frozenKinetic);
  for (const c of field.more ?? []) more(c.kind, c.label, c.by ?? 1);

  const shut = shutDownBy(defender, sources);
  if (shut) changes.push({ kind: "suppressed", label: `Suppressed by ${shut.source}`, by: null });
  const off = Boolean(shut) || has(defender.statuses, "suppressed");
  const resistance = defender.resistances?.find((r) => r.type === type && !(off && r.origin === "gear"));
  if (type && resistance) {
    const less = (extra?.pierce ?? 0) / 100 + (has(defender.statuses, "exposed") ? 0.25 : 0);
    const left = Math.max(0, resists(resistance) - less);
    if (left > 0) changes.push({ kind: "resisted", label: `Resists ${DAMAGE[type].label.toLowerCase()}`, by: 1 - left });
    else changes.push({ kind: "pierced", label: "Got through their resistance", by: null });
  }
  return [...changes, ...(field.also ?? [])];
}

/**
 * Attack = attribute + rank attack bonus + ability power + speed edge.
 * Damage = max(1, attack × weaknesses and resistances - (guard - opening)), or 0 against an immunity.
 * What that is worth between two people of different sizes comes last: see lib/scale/gap.ts.
 * There are no dice. The same two sheets always give the same number, so players can check it.
 */
export function resolveAttack(
  attacker: AttackSide,
  defender: AttackSide,
  ability?: AbilitySpec,
  guardRules: GuardRules = RULES,
  field: Field = {},
  how: Effort = {},
): { damage: number; log: AttackLog } {
  const strike: AttributeKey =
    effective(attacker.stats, "combat", attacker.abilities) > effective(attacker.stats, "strength", attacker.abilities) ? "combat" : "strength";
  const attribute = ability ? ability.attribute : strike;
  const attributeValue = effective(attacker.stats, attribute, attacker.abilities);
  const power = ability ? abilityPower(ability) : 0;
  const lead = liveSpeed(attacker) - liveSpeed(defender);
  const speedEdge = Math.max(0, Math.floor(lead / RULES.speedEdgeDivisor));
  const plan = has(attacker.statuses, "prepared") ? Math.floor(effective(attacker.stats, "intelligence", attacker.abilities) * SCALE.plan) : 0;
  const attack = attributeValue + attacker.rank.attackBonus + power + speedEdge + plan;

  // A strike is a fist or a blade. Everybody has one.
  const type = ability ? ability.damageType : "kinetic";
  const moment: Change[] = [];
  if (how.spotlight) moment.push({ kind: "spotlight", label: "Spotlight", by: SCALE.spotlight });
  if (how.leverage === "gambit") moment.push({ kind: "gambit", label: "Underdog’s gambit", by: 1 + SCALE.gambit * (how.points ?? 0) });
  const changes = changesTo(attacker, defender, ability, type, moment.length > 0 ? { ...field, also: [...(field.also ?? []), ...moment] } : field);
  const immune = changes.some((c) => c.kind === "immune");
  const force = Math.floor(changes.reduce((n, c) => n * (c.by ?? 1), attack) + 1e-9);

  const durability = effective(defender.stats, guardedBy(type), defender.abilities);
  const baseGuard = Math.floor(durability / guardRules.guardDivisor) + (guardRules.rankHpInGuard ? defender.rank.hpBonus : 0);
  const raised = Boolean(defender.defending) && ability?.extra !== "precise";
  const open = how.leverage === "brilliance" || how.leverage === "gambit";
  const guard = open ? 0 : Math.floor((raised ? baseGuard * RULES.defendMultiplier : baseGuard) * (has(defender.statuses, "exposed") ? 0.5 : 1) * (field.guard ?? 1));
  const opening = field.noOpenings || has(attacker.statuses, "blinded") ? 0 : Math.min(guard, Math.floor(effective(attacker.stats, "intelligence", attacker.abilities) / RULES.openingDivisor));
  const net = immune ? 0 : Math.max(1, force - (guard - opening));
  const wide = field.also?.find((c) => c.kind === "wide")?.by ?? 1;
  const spot = field.more?.find((c) => c.kind === "spot")?.label ?? null;
  const { damage, log: gap } = crossGap({ from: attacker, to: defender, net, full: maxHp(defender.stats, defender.rank), strike: !ability, equalizer: ability?.extra === "equalizer", weak: weakTo(defender, ability?.sources ?? [], type), spot, how, guarded: raised, wide });

  return {
    damage,
    log: {
      attribute,
      attributeLabel: ATTRIBUTES[attribute].label,
      attributeValue,
      attackBonus: attacker.rank.attackBonus,
      power,
      speedEdge,
      attack,
      durability,
      opening,
      guard,
      defending: raised,
      damage,
      type,
      guardedBy: guardedBy(type),
      changes,
      force,
      ...(plan > 0 && { plan }),
      ...(gap && { gap }),
    },
  };
}

/**
 * Raises a build to `target` total points, handing out the difference in proportion to what is
 * already there so a speedster stays a speedster. Largest remainders get the leftover points.
 */
export function raiseToTotal(stats: StatBlock, target: number): StatBlock {
  const total = calculateTotal(stats);
  const gain = target - total;
  if (gain <= 0) return { ...stats };
  const shares = ATTRIBUTE_KEYS.map((key) => {
    const exact = total > 0 ? (stats[key] / total) * gain : gain / ATTRIBUTE_KEYS.length;
    return { key, whole: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = gain - shares.reduce((s, x) => s + x.whole, 0);
  for (const share of [...shares].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    share.whole += 1;
    left -= 1;
  }
  const next = { ...stats };
  for (const share of shares) next[share.key] += share.whole;
  return next;
}
