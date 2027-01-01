import { ATTRIBUTES, type AttributeKey } from "./attributes";
import type { Fighter, FighterSnapshot } from "./combat-engine";
import { bestow, has, isGood, type Status, type StatusKey } from "./powers";
import { RULES } from "./rules";
import { abilityPower, effective, maxHp, shutDownBy, type AbilitySpec, type AttackSide } from "./stats";
import { cleanses, kindOf, REACH, shareOf, TWISTS, twistOf, type ReachKey, type Support, type SupportKind, type TwistKey } from "./support";

/**
 * How healing lands, in duels, boss fights and team fights alike. Hits are worked out in lib/stats.ts, and nothing here
 * changes them: this is what stands in front of the damage once it is known, and everything that gives HP back.
 * Pure, so the browser can show what a move will do before anybody makes it.
 */
export type Member = Fighter & { state?: "IN" | "DOWN" | "OUT"; /** Has been brought back once, which is as often as it goes. */ revived?: boolean };
export type Moving = AbilitySpec & { support: Support };
/** A safe place that somebody has opened for their side. */
export type Haven = { name: string; /** Whoever opened it. */ by: string; who: string; heal: number; turns: number; focused?: boolean };
/** Somebody who waits to take a hit for somebody else. `less` is what they take off it. */
export type Watch = { on: string; turns: number; less: number };

export type HealChange = { label: string; by: number };
/** What a support move did for one person. */
export type Mended = {
  target: FighterSnapshot;
  healed: number;
  changes: HealChange[];
  /** What it left with them, and how much of it. */
  gave: { status: StatusKey; amount: number | null; turns: number }[];
  removed: StatusKey[];
  /** Something is the reason it did not do all it could. */
  note?: string;
};
export type SupportLog = {
  kind: SupportKind;
  reach: ReachKey;
  twist: TwistKey | null;
  attribute: AttributeKey;
  attributeValue: number;
  attackBonus: number;
  power: number;
  force: number;
  /** How much of that one person gets, by what it does, for how long, and for how many people. */
  share: number;
  changes: HealChange[];
  /** What comes out of all that, before whoever gets it comes into it. */
  strength: number;
  /** What shut it down, so that it cost them the turn and did nothing. */
  stopped: string | null;
  /** HP the one who made it gave up. */
  paid: number;
  on: Mended[];
  haven: Haven | null;
  guard: { name: string; turns: number; less: number } | null;
};

const snap = (f: Fighter, before: number): FighterSnapshot => ({ characterId: f.characterId, name: f.name, hp: f.hp, maxHp: f.maxHp, energy: f.energy, maxEnergy: f.maxEnergy, hpBefore: before });
const floor = (n: number) => Math.floor(n + 1e-9);

// ---- HP going down

/** Takes damage off somebody: their shield first, then their HP. A hit can also give something back, if they were ready for it. Nothing like that is in the way of an underdog's gambit. */
export function wound(f: Fighter, damage: number, hit = true, past = false): { lost: number; shielded: number; /** Whoever had put the shield there. */ shieldBy?: string; returned: number } {
  const shield = past ? undefined : f.statuses.find((s) => s.key === "shielded");
  const shielded = Math.min(shield?.hp ?? 0, damage);
  if (shield && shielded > 0) f.statuses = shielded >= shield.hp! ? f.statuses.filter((s) => s !== shield) : f.statuses.map((s) => (s === shield ? { ...s, hp: s.hp! - shielded } : s));
  const lost = Math.min(f.hp, damage - shielded);
  f.hp -= lost;
  const ready = hit && !past && !(damage > 0 && lost === 0) ? f.statuses.find((s) => s.key === "absorbing") : undefined;
  if (!ready || f.hp === 0) return { lost, shielded, shieldBy: shield?.by, returned: 0 };
  f.statuses = f.statuses.filter((s) => s !== ready);
  return { lost, shielded, shieldBy: shield?.by, returned: give(f, Math.min(lost, ready.hp ?? 0)).healed };
}

/** A heavy hit breaks the concentration of whoever took it. Returns whether anything ended with that. */
export function unfocus(f: Fighter, lost: number, side: Fighter[]): boolean {
  if (lost < f.maxHp * RULES.breaksFocus) return false;
  let broke = false;
  for (const m of side) {
    const left = m.statuses.filter((s) => !(s.focused && s.by === f.characterId));
    if (left.length === m.statuses.length) continue;
    m.statuses = left;
    broke = true;
  }
  return broke;
}

// ---- HP coming back

/** What is on somebody that makes healing do more or less for them. */
export function healingOn(f: Pick<Fighter, "statuses">): HealChange[] {
  return [...(has(f.statuses, "blessed") ? [{ label: "Blessed", by: RULES.blessedHeal }] : []), ...(has(f.statuses, "necrotic") ? [{ label: "Necrotic", by: RULES.necroticHeal }] : []), ...(has(f.statuses, "cursed") ? [{ label: "Cursed", by: 0 }] : [])];
}
const all = (changes: HealChange[]) => changes.reduce((n, c) => n * c.by, 1);

/** Gives HP back, as much as there is room for. Everything that heals goes through here: moves, health packs, drained HP. */
export function give(f: Fighter, amount: number): { healed: number; over: number; changes: HealChange[] } {
  const changes = healingOn(f);
  const most = Math.max(0, floor(amount * all(changes)));
  const healed = f.hp > 0 ? Math.min(f.maxHp - f.hp, most) : 0;
  f.hp += healed;
  return { healed, over: most - healed, changes };
}

// ---- What a move is worth

/** The same sum as for an attack, without the speed: nobody dodges a bandage. */
export function forceOf(healer: AttackSide, a: Pick<Moving, "attribute" | "cost" | "cooldown" | "extra">): number {
  return effective(healer.stats, a.attribute, healer.abilities) + healer.rank.attackBonus + abilityPower(a);
}
const wide = (s: Support) => (kindOf(s.kind).reach.length > 1 ? REACH[s.reach].share : 1);
const worth = (s: Support) => shareOf(s.kind, s.lasts) * wide(s);

/** How much one person gets out of it on an ordinary day: no twist, and nothing on them. */
export const strengthOf = (healer: AttackSide, a: Moving) => floor(forceOf(healer, a) * worth(a.support) * (a.support.twist === "focused" ? RULES.focusedHeal : 1));

const hurt = (f: Fighter) => f.hp / f.maxHp;
const meets = (twist: TwistKey | null, on: "target" | "self", f: Fighter): HealChange[] => {
  const when = twistOf(twist)?.when;
  if (!when || when.on !== on || !(when.full ? f.hp >= f.maxHp : hurt(f) < when.under!)) return [];
  return [{ label: TWISTS[twist!].label, by: when.by }];
};

// ---- Who it is for

const standing = (m: Member) => (m.state ?? "IN") === "IN";
/** Everybody it reaches by itself, and how many its player still has to choose. */
export function reachOf(caster: Member, a: Moving, side: Member[]): { always: Member[]; choose: number; from: Member[] } {
  const { kind, reach } = a.support;
  const others = side.filter((m) => m.characterId !== caster.characterId);
  const up = others.filter(standing);
  const from = kind === "revive" ? others.filter((m) => m.state === "DOWN") : up;
  switch (reach) {
    case "self":
      return { always: [caster], choose: 0, from: [] };
    case "ally":
      return { always: [], choose: 1, from };
    case "both":
      return { always: [caster], choose: Math.min(1, up.length), from: up };
    case "pick":
      return { always: [], choose: Math.max(1, Math.min(2, up.length)), from: up };
    case "all":
      return { always: side.filter(standing), choose: 0, from: [] };
    case "worst": {
      const all = kind === "sacrifice" ? up : side.filter(standing);
      const worst = all.reduce<Member | null>((low, m) => (!low || hurt(m) < hurt(low) ? m : low), null);
      return { always: worst ? [worst] : [], choose: 0, from: [] };
    }
  }
}
/** Why it would do nothing for this person, in a few words, or null. */
export function pointless(a: Moving, m: Member): string | null {
  const { kind, twist } = a.support;
  if (kind === "revive") return m.revived ? "Brought back once already" : null;
  if (kind === "cleanse") return m.statuses.some((s) => !isGood(s.key)) || twist === "blessing" ? null : "Nothing to take away";
  if (kind === "mend" || kind === "sacrifice") {
    if (has(m.statuses, "cursed") && twist !== "blessing") return "Cursed, so nothing heals them";
    if (m.hp >= m.maxHp && twist !== "overflowing" && twist !== "blessing") return "At full HP";
  }
  return null;
}
const HEALS: SupportKind[] = ["mend", "regrow", "haven", "sacrifice", "absorb"];

/** Why a support move cannot be used now, apart from its price and its wait, or null. */
export function whyNoSupport(caster: Member, a: Moving, side: Member[], { haven, barren }: { /** One their side has open already. */ haven?: Haven | null; /** Where nothing heals. */ barren?: string | null } = {}): string | null {
  const { kind } = a.support;
  const { always, choose, from } = reachOf(caster, a, side);
  if (barren && HEALS.includes(kind)) return `Nothing heals in ${barren}`;
  if (choose > from.length || (choose === 0 && always.length === 0)) return kind === "revive" ? "Nobody is down" : "Nobody else on your side";
  if (kind === "guard" && has(caster.statuses, "restrained")) return "Cannot step in while restrained";
  if (choose > 0 && has(caster.statuses, "blinded")) return "Cannot pick anybody out while blinded";
  if (kind === "sacrifice" && caster.hp <= caster.maxHp * RULES.sacrificeFloor) return "Too hurt to give any HP away";
  if (kind === "haven" && haven) return `${haven.name} is still open`;
  const reasons = [...always, ...from].map((m) => pointless(a, m));
  return reasons.length > 0 && reasons.every(Boolean) ? (reasons.length === 1 || new Set(reasons).size === 1 ? reasons[0] : "Nobody needs it now") : null;
}

// ---- Making it

type Cast = {
  caster: Member;
  a: Moving;
  side: Member[];
  /** Whoever its player chose. */
  on: Member[];
  /** Turns to add for somebody who is yet to move this round, so that a shield is worth the same to everybody. */
  late?: (m: Member) => number;
};
/** Does what a support move does. Whoever calls it has checked that it can be used, and works on copies. */
export function castSupport({ caster, a, side, on, late = () => 0 }: Cast): { log: SupportLog; haven: Haven | null; watch: Watch | null } {
  const { kind, reach, twist } = a.support;
  const lasts = a.support.lasts ?? 1;
  const force = forceOf(caster, a);
  const changes = [...meets(twist, "self", caster), ...(twist === "focused" ? [{ label: TWISTS.focused.label, by: RULES.focusedHeal }] : [])];
  const raw = force * worth(a.support) * all(changes);
  const log: SupportLog = { kind, reach, twist, attribute: a.attribute, attributeValue: effective(caster.stats, a.attribute, caster.abilities), attackBonus: caster.rank.attackBonus, power: abilityPower(a), force, share: worth(a.support), changes, strength: floor(raw), stopped: shutDownBy(caster, a.sources)?.source ?? null, paid: 0, on: [], haven: null, guard: null };
  if (log.stopped) return { log, haven: null, watch: null };

  if (kind === "haven") {
    log.haven = { name: a.name, by: caster.name, who: caster.characterId, heal: log.strength, turns: lasts, ...(twist === "focused" && { focused: true }) };
    return { log, haven: log.haven, watch: null };
  }
  let given = raw;
  if (kind === "sacrifice") {
    log.paid = Math.min(caster.hp - 1, Math.floor(caster.hp * RULES.sacrificeShare));
    caster.hp -= log.paid;
    given += log.paid * RULES.sacrificeArrives;
    log.strength = floor(given);
  }
  let watch: Watch | null = null;
  const reached = [...reachOf(caster, a, side).always, ...on];
  for (const m of reached) {
    const before = m.hp;
    const done: Mended = { target: snap(m, before), healed: 0, changes: [], gave: [], removed: [] };
    const leave = (status: Status, amount: number | null) => {
      m.statuses = bestow(m.statuses, { ...status, turns: status.turns + late(m), by: caster.characterId });
      done.gave.push({ status: status.key, amount, turns: status.turns });
    };
    switch (kind) {
      case "mend":
      case "sacrifice": {
        const moment = meets(twist, "target", m);
        const { healed, over, changes } = give(m, given * all(moment));
        done.healed = healed;
        done.changes = [...moment, ...changes];
        const shield = twist === "overflowing" ? Math.floor(over * RULES.overflowShield) : 0;
        if (shield > 0) leave({ key: "shielded", turns: 2, hp: shield, full: shield }, shield);
        break;
      }
      case "regrow":
        leave({ key: "regenerating", turns: lasts, heal: log.strength, ...(twist === "focused" && { focused: true }) }, log.strength);
        break;
      case "shield":
        leave({ key: "shielded", turns: lasts, hp: log.strength, full: log.strength }, log.strength);
        break;
      case "absorb":
        leave({ key: "absorbing", turns: lasts, hp: log.strength }, log.strength);
        break;
      case "cleanse": {
        const bad = m.statuses.filter((s) => !isGood(s.key));
        const gone = bad.slice(-cleanses(log.power, twist));
        done.removed = gone.map((s) => s.key).reverse();
        m.statuses = m.statuses.filter((s) => !gone.includes(s));
        break;
      }
      case "revive":
        Object.assign(m, { state: "IN", revived: true, statuses: [], defending: false, hp: Math.max(Math.ceil(m.maxHp * RULES.reviveLeast), Math.min(Math.floor(m.maxHp * RULES.reviveMost), log.strength)) });
        done.healed = m.hp;
        break;
      case "guard":
        watch = { on: m.characterId, turns: lasts, less: log.strength };
        log.guard = { name: m.name, turns: lasts, less: log.strength };
        break;
    }
    if (twist === "blessing") leave({ key: "blessed", turns: 3 }, null);
    done.target = snap(m, before);
    log.on.push(done);
  }
  return { log, haven: null, watch };
}

/** What a move would do for whoever it reaches, without doing it. */
export function foresee(caster: Member, a: Moving, side: Member[], on: string[] = []): SupportLog {
  const copies = structuredClone(side);
  const find = (id: string) => copies.find((m) => m.characterId === id)!;
  return castSupport({ caster: find(caster.characterId), a, side: copies, on: on.map(find) }).log;
}

/** Lets a sanctuary do its work for one round. Returns what everybody got, and whether it is still there. */
export function shelter(haven: Haven, side: Member[]): { healed: { name: string; healed: number }[]; left: Haven | null } {
  const healed = side.filter(standing).map((m) => ({ name: m.name, healed: give(m, haven.heal).healed }));
  return { healed, left: haven.turns > 1 ? { ...haven, turns: haven.turns - 1 } : null };
}

/** In a few words, for a button: what one person gets, or everybody it reaches. */
export function gives(log: SupportLog, id?: string): string {
  if (log.haven) return `+${log.haven.heal} HP a round each`;
  if (!id && log.on.length > 1) {
    const each = [...new Set(log.on.map((m) => m.healed))].sort((a, b) => a - b);
    if (log.kind === "mend") return each.length === 1 ? `+${each[0]} HP each` : `+${each[0]} to ${each.at(-1)} HP each`;
    if (log.kind === "cleanse") return "Takes away what is on them";
    return `${gives(log, log.on[0].target.characterId)} each`;
  }
  if (log.guard) return `${log.guard.less} less damage`;
  const one = log.on.find((m) => m.target.characterId === id) ?? log.on[0];
  if (!one) return "";
  if (log.kind === "regrow") return `+${log.strength} HP a turn`;
  if (log.kind === "shield") return `Shield of ${log.strength}`;
  if (log.kind === "absorb") return `Up to ${log.strength} HP back`;
  if (log.kind === "cleanse") return one.removed.length === 0 ? (one.gave.length > 0 ? "Blessed" : "Nothing to take away") : `${one.removed.length} taken away`;
  if (log.kind === "revive") return `Back with ${one.healed} HP`;
  return `+${one.healed} HP`;
}
export const attributeName = (key: AttributeKey) => ATTRIBUTES[key].label;

/** What a move comes to on a sheet, for whoever is writing one: the number, and what there is to know about it. */
export function previewOf(a: Moving, healer: AttackSide): { big: string; more: string[] } {
  const { kind, reach, lasts, twist } = a.support;
  const n = strengthOf(healer, a);
  const theirs = maxHp(healer.stats, healer.rank);
  const each = reach === "self" || reach === "ally" || reach === "worst" ? "" : " each";
  const turns = (one: string) => `For ${lasts} ${lasts === 1 ? one : `${one}s`}`;
  const when = twistOf(twist)?.when;
  const more = [
    when && `${TWISTS[twist!].label}: ${floor(n * when.by)} instead, ${when.on === "target" ? "for somebody" : "while you have"} ${when.full ? "all of your HP" : `${when.on === "target" ? "with less" : "less"} than ${when.under === 0.5 ? "half" : "a quarter"} of ${when.on === "target" ? "their" : "your"} HP`}`,
    twist === "blessing" && `Everything that heals them does ${Math.round((RULES.blessedHeal - 1) * 100)}% more, for three turns`,
    twist === "overflowing" && "Half of what does not fit becomes a shield, for two turns",
  ];
  const facts = (big: string, ...lines: (string | false)[]) => ({ big, more: [...lines, ...more, kind !== "cleanse" && kind !== "guard" && `Somebody with the same sheet has ${theirs} HP`].filter((x): x is string => Boolean(x)) });
  switch (kind) {
    case "mend":
      return facts(`+${n} HP${each}`);
    case "regrow":
      return facts(`+${n} HP a turn${each}`, `${turns("turn")}, ${n * lasts!} in all`, twist === "focused" && `It ends when you lose ${Math.ceil(theirs * RULES.breaksFocus)} HP to one hit`);
    case "shield":
      return facts(`Takes ${n} damage${each}`, turns("turn"));
    case "absorb":
      return facts(`Up to ${n} HP back`, "From the next hit, and never more than it did");
    case "haven":
      return facts(`+${n} HP a round each`, turns("round"), "In a duel, for yourself", twist === "focused" && `It ends when you lose ${Math.ceil(theirs * RULES.breaksFocus)} HP to one hit`);
    case "cleanse": {
      const many = cleanses(abilityPower(a), twist);
      return facts(twist === "thorough" ? "Everything goes" : `Takes away ${many}${each}`, twist !== "thorough" && many < 4 && `One more for every 10 power. This has ${abilityPower(a)}`);
    }
    case "sacrifice": {
      const paid = Math.floor(theirs * RULES.sacrificeShare);
      return facts(`+${floor(n + paid * RULES.sacrificeArrives)} HP`, `From full HP. It costs you ${paid}`);
    }
    case "revive":
      return facts(`Back with ${Math.max(Math.ceil(theirs * RULES.reviveLeast), Math.min(Math.floor(theirs * RULES.reviveMost), n))} HP`, "They move again from the next round on");
    case "guard":
      return facts(`${n} less damage`, `${turns("turn")}, or until you have taken one hit for them`);
  }
}
