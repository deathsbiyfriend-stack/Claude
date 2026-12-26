import { describe, expect, it } from "vitest";
import type { StatBlock } from "./attributes";
import { callTime, IllegalMove, takeTurn, whyNot, type CombatAction, type Fighter } from "./combat-engine";
import { afflict, cannotResist, clash, EXTRA_KEYS, extraOf, extrasFor, powersOf, readStatuses, readWeaknesses, resistancePrice, weaknessKey, type Resistance, type Status, type Weakness } from "./powers";
import { RULES } from "./rules";
import { characterSchema, immunitySchema } from "./schemas";
import { DEFAULT_RANKS, energyCost, maxEnergy, maxHp, resolveAttack, type AbilitySpec, type AttackSide } from "./stats";

const attack = (over: Partial<AbilitySpec> = {}): AbilitySpec => ({ id: "x", name: "Blast", type: "ACTIVE", attribute: "energy", cost: 10, cooldown: 0, damageType: "heat", extra: null, origin: "innate", sources: [], ...over });
function fighter(id: string, over: Partial<Fighter> = {}, stats: Partial<StatBlock> = {}): Fighter {
  const block: StatBlock = { strength: 20, speed: 10, intelligence: 10, durability: 15, energy: 30, combat: 10, ...stats };
  const hp = maxHp(block, DEFAULT_RANKS[0]);
  const energy = maxEnergy(block);
  return { characterId: id, name: id, stats: block, rank: DEFAULT_RANKS[0], abilities: [attack()], hp, maxHp: hp, energy, maxEnergy: energy, defending: false, cooldowns: {}, weaknesses: [], resistances: [], immunity: null, statuses: [], ...over };
}
const broad = (type: "heat" | "kinetic" | "magical"): Weakness => ({ kind: "broad", type, why: "" });
const minor = (type: Resistance["type"], origin: Resistance["origin"] = "innate"): Resistance => ({ type, tier: "minor", origin, from: "sheet" });

describe("the order a hit is worked out in", () => {
  // The two from the specification, with this engine's guard: Durability or Intelligence divided by three, less the opening.
  const hitter: AttackSide = { rank: DEFAULT_RANKS[1], abilities: [], stats: { strength: 70, combat: 50, speed: 60, energy: 40, intelligence: 60, durability: 60 } };
  const lantern: AttackSide = { rank: DEFAULT_RANKS[0], abilities: [], stats: { strength: 45, combat: 40, speed: 40, energy: 50, intelligence: 45, durability: 50 }, weaknesses: [{ kind: "suppress", source: "Yellow light", why: "" }], resistances: [minor("kinetic", "gear")] };
  const slug = attack({ attribute: "strength", cost: 11, damageType: "kinetic", sources: ["yellow light"] });
  const raw = 70 + 9 + 11 + 10;

  it("ignores resistance from gear when the source that shuts it down is used", () => {
    const { damage, log } = resolveAttack(hitter, lantern, slug);
    expect(log.changes!.map((c) => c.kind)).toEqual(["suppressed"]);
    expect(damage).toBe(raw - (log.guard - log.opening));
  });
  it("counts the resistance without that source, and counts an innate one either way", () => {
    expect(resolveAttack(hitter, lantern, { ...slug, sources: [] }).log.force).toBe(raw * 0.75);
    expect(resolveAttack(hitter, { ...lantern, resistances: [minor("kinetic")] }, slug).log.force).toBe(raw * 0.75);
  });
  it("keeps the resistance off for as long as the gear is switched off", () => {
    expect(resolveAttack(hitter, { ...lantern, statuses: [{ key: "suppressed", turns: 1 }] }, { ...slug, sources: [] }).log.force).toBe(raw);
  });
  it("guards against magic with Intelligence", () => {
    const { log } = resolveAttack(hitter, { ...lantern, weaknesses: [broad("magical")] }, attack({ attribute: "energy", cost: 11, damageType: "magical" }));
    expect(log).toMatchObject({ guardedBy: "intelligence", guard: 15, force: Math.floor((40 + 9 + 11 + 10) * RULES.broadWeakness) });
  });
  it("never does more than the most a weakness allows, however many meet", () => {
    const { log } = resolveAttack(hitter, { ...lantern, resistances: [], weaknesses: [broad("kinetic"), { kind: "specific", source: "Nth metal", why: "" }], statuses: [{ key: "frozen", turns: 1 }] }, { ...slug, sources: ["Nth Metal"] });
    expect(log.force).toBe(raw * RULES.maxAmplify);
  });
  it("does nothing against an immunity, and half with a breaker", () => {
    const immune: AttackSide = { ...lantern, immunity: { kind: "type", type: "heat" } };
    expect(resolveAttack(hitter, immune, attack()).damage).toBe(0);
    const broken = resolveAttack(hitter, immune, attack({ extra: "breaker" }));
    expect(broken.log.force).toBe(Math.floor((40 + 9 + 10 + 10) / 2));
    expect(broken.damage).toBeGreaterThan(0);
  });
  it("leaves attacks without a damage type exactly as they were", () => {
    const { damage, log } = resolveAttack(hitter, { ...lantern, weaknesses: [broad("heat")], resistances: [minor("heat")] }, attack({ damageType: null }));
    expect(log.changes).toEqual([]);
    expect(damage).toBe(log.attack - (log.guard - log.opening));
  });
  it("pierces resistance point for point", () => {
    const major: AttackSide = { ...lantern, resistances: [{ ...minor("heat"), tier: "major" }] };
    const force = (extra: AbilitySpec["extra"]) => resolveAttack(hitter, major, attack({ extra })).log.force;
    expect([force(null), force("pierce25"), force("pierce50")]).toEqual([34, 51, 69]);
  });
  it("is no longer shut down by a source it became immune to", () => {
    expect(resolveAttack(hitter, { ...lantern, immunity: { kind: "source", source: "Yellow Light" } }, slug).log.changes!.map((c) => c.kind)).toEqual(["resisted"]);
  });
});

describe("what hits leave behind", () => {
  const using = (extra: AbilitySpec["extra"], over: Partial<AbilitySpec> = {}) => fighter("a", { abilities: [attack({ extra, ...over })] });
  const hit: CombatAction = { type: "ability", abilityId: "x" };

  it("burns at the start of both of the next two turns", () => {
    const first = takeTurn("e", 1, using("burning"), fighter("b"), hit);
    const tick = Math.round(first.log.damage * 0.2);
    expect(first.target.hp).toBe(first.target.maxHp - first.log.damage - tick);
    const second = takeTurn("e", 1, first.target, first.actor, { type: "defend" });
    const third = takeTurn("e", 2, second.target, second.actor, { type: "defend" });
    expect(third.target.hp).toBe(first.target.hp - tick);
    const fourth = takeTurn("e", 2, third.target, third.actor, { type: "defend" });
    expect(fourth.actor.statuses).toEqual([]);
  });
  it("adds bleeding up, three times at most", () => {
    let on: Status[] = [];
    for (let i = 0; i < 5; i++) on = afflict(on, "bleeding", 30);
    expect(on).toEqual([{ key: "bleeding", turns: 3, tick: 9, stacks: 3 }]);
  });
  it("takes one turn from somebody who is stunned, and never two in a row", () => {
    const first = takeTurn("e", 1, { ...using("stunned"), energy: 60, maxEnergy: 60 }, fighter("b"), hit);
    expect(first.log).toMatchObject({ again: true });
    expect(first.log.events).toEqual([{ type: "status", who: "b", status: "stunned" }, { type: "lost", who: "b", status: "stunned" }]);
    const again = takeTurn("e", 1, first.actor, first.target, hit);
    expect(again.log).toMatchObject({ again: false });
    expect(again.log.events).toEqual([{ type: "status", who: "b", status: "stunned", shrugged: true }]);
    // After a turn of their own, they can be stunned again.
    const theirs = takeTurn("e", 2, again.target, again.actor, { type: "defend" });
    expect(theirs.actor.statuses).toEqual([]);
  });
  it("wins the fight if the burning finishes it", () => {
    const { log } = takeTurn("e", 1, fighter("a"), fighter("b", { hp: 30, statuses: [{ key: "burning", turns: 2, tick: 40 }] }), { type: "defend" });
    expect(log.winnerId).toBe("a");
    expect(log.target.hp).toBe(0);
  });
  it("switches gear off for one turn, and only gear", () => {
    const ring = attack({ id: "ring", origin: "gear" });
    const lantern = fighter("b", { abilities: [ring, attack({ id: "will" })], weaknesses: [{ kind: "suppress", source: "Fear", why: "" }] });
    const { target } = takeTurn("e", 1, using(null, { sources: ["fear"] }), lantern, hit);
    expect(whyNot(target, ring)).toBe("Switched off this turn");
    expect(whyNot(target, attack({ id: "will" }))).toBeNull();
    expect(() => takeTurn("e", 1, target, fighter("a"), { type: "ability", abilityId: "ring" })).toThrow(IllegalMove);
    const later = takeTurn("e", 1, target, fighter("a"), { type: "strike" });
    expect(whyNot(later.actor, ring)).toBeNull();
  });
  it("keeps the blinded from aiming and the deafened from screaming", () => {
    expect(whyNot(fighter("a", { statuses: [{ key: "blinded", turns: 1 }] }), attack({ extra: "precise" }))).toMatch(/blinded/);
    expect(whyNot(fighter("a", { statuses: [{ key: "deafened", turns: 1 }] }), attack({ damageType: "sonic" }))).toMatch(/deafened/);
  });
  it("lets an ultimate happen once", () => {
    const first = takeTurn("e", 1, using("ultimate", { cost: 20 }), fighter("b"), hit);
    expect(first.log.attack!.power).toBe(20 + RULES.ultimatePower);
    let me = first.actor;
    for (let i = 0; i < 12; i++) me = takeTurn("e", 1, me, fighter("b"), { type: "defend" }).actor;
    expect(whyNot(me, me.abilities[0])).toBe("Used up for this fight");
  });
  it("gives back a third of a draining hit, and no more than was missing", () => {
    const hurt = takeTurn("e", 1, { ...using("draining"), hp: 50 }, fighter("b"), hit);
    expect(hurt.log.healed).toBe(Math.floor(hurt.log.damage / 3));
    expect(takeTurn("e", 1, using("draining"), fighter("b"), hit).log.healed).toBe(0);
  });
});

describe("limits", () => {
  it("costs more for somebody who runs on fuel", () => {
    const fuel: Weakness[] = [{ kind: "drawback", drawback: "fuel", why: "" }];
    expect(energyCost(attack({ extra: "burning" }), fuel)).toBe(10 + 5 + RULES.fuelCost);
  });
  it("never lets somebody who recharges use two abilities in a row", () => {
    const me = fighter("a", { weaknesses: [{ kind: "drawback", drawback: "recharge", why: "" }], abilities: [attack(), attack({ id: "y" })] });
    const first = takeTurn("e", 1, me, fighter("b"), { type: "ability", abilityId: "x" });
    expect(first.actor.abilities.map((a) => whyNot(first.actor, a))).toEqual(["Ready in 1 turn", "Ready in 1 turn"]);
    const second = takeTurn("e", 1, first.actor, fighter("b"), { type: "strike" });
    expect(second.actor.abilities.map((a) => whyNot(second.actor, a))).toEqual([null, null]);
  });
  it("burns energy at the start of their turn", () => {
    const { target, log } = takeTurn("e", 1, fighter("a"), fighter("b", { weaknesses: [{ kind: "drawback", drawback: "drain", why: "" }] }), { type: "strike" });
    expect(target.energy).toBe(27);
    expect(log.events).toEqual([{ type: "drain", who: "b", energy: 3 }]);
  });
  it("gives a fight that never ends to whoever has more left, by share and not by size", () => {
    const small = fighter("a", {}, { durability: 5 });
    const big = fighter("b", { hp: 100 }, { durability: 38 });
    const log = callTime(takeTurn("e", 30, small, big, { type: "defend" }));
    expect(log).toMatchObject({ winnerId: "a", again: false });
    expect(callTime(takeTurn("e", 30, fighter("a"), fighter("b"), { type: "defend" })).winnerId).toBeNull();
  });
});

describe("resistances", () => {
  it("cannot be had against a weakness, and there are two minor or one major", () => {
    expect(clash([broad("heat")], "heat")).toMatch(/heat/);
    expect(clash([broad("heat")], "cold")).toBeNull();
    expect(cannotResist([], 1)).toMatch(/free/);
    expect([cannotResist([minor("cold")], 1), cannotResist([minor("cold")], 2)]).toEqual([null, null]);
    expect(cannotResist([minor("cold"), minor("heat")], 2)).toMatch(/two/);
    expect(cannotResist([{ ...minor("cold"), tier: "major" }], 1)).toMatch(/major/);
  });
  it("costs more at a higher rank", () => {
    expect([1, 2, 7].map((rank) => resistancePrice(200, rank))).toEqual([200, 250, 500]);
  });
});

describe("what the database holds", () => {
  it("skips anything it does not know", () => {
    expect(readWeaknesses([{ kind: "broad", type: "toString" }, { kind: "broad", type: "heat", why: "" }, { kind: "drawback", drawback: "constructor" }, null].filter(Boolean))).toEqual([broad("heat")]);
    expect(readStatuses([{ key: "burning", turns: 0 }, { key: "burning", turns: 1 }, { key: "nope", turns: 3 }])).toEqual([{ key: "burning", turns: 1 }]);
    expect(readWeaknesses(null)).toEqual([]);
  });
  it("adds the weakness an immunity costs", () => {
    const c = powersOf({ weaknesses: [broad("kinetic")], resistances: [], immunities: [{ kind: "type", subject: "heat", weakness: "Cold iron", weaknessReason: "Old magic" }] });
    expect(c.immunity).toEqual({ kind: "type", type: "heat" });
    expect(c.weaknesses.at(-1)).toEqual({ kind: "specific", source: "Cold iron", why: "Old magic" });
  });
  it("tells different weaknesses apart, but not different spellings or order", () => {
    const kryptonite = (source: string): Weakness => ({ kind: "specific", source, why: source });
    expect(weaknessKey([broad("heat"), kryptonite("Kryptonite")])).toBe(weaknessKey([kryptonite("kryptonite "), broad("heat")]));
    expect(weaknessKey([broad("heat")])).not.toBe(weaknessKey([broad("kinetic")]));
  });
});

describe("the sheet", () => {
  const sheet = {
    name: "Victor Fries", kind: "CANON", backstory: "x".repeat(90), portraitUrl: null, stats: { strength: 10, speed: 10, intelligence: 20, durability: 14, energy: 30, combat: 10 },
    abilities: [{ name: "Freeze ray", description: "It is very cold.", type: "ACTIVE", attribute: "energy", cost: 10, cooldown: 1, damageType: "cold", extra: null, origin: "gear", sources: [] }],
    weaknesses: [broad("heat")], resistance: { type: "cold", origin: "gear" },
  };
  const problems = (over: object) => {
    const result = characterSchema.safeParse({ ...sheet, ...over });
    return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
  };
  const ability = (over: object) => ({ abilities: [{ ...sheet.abilities[0], ...over }] });

  it("passes when it is complete", () => expect(problems({})).toEqual([]));
  it("needs a weakness to a damage type", () => {
    expect(problems({ weaknesses: [] })).toEqual(["weaknesses"]);
    expect(problems({ weaknesses: [{ kind: "specific", source: "Fire", why: "He melts, more or less." }] })).toEqual(["weaknesses"]);
    expect(problems({ weaknesses: [broad("heat"), broad("heat")] })).toEqual(["weaknesses"]);
  });
  it("wants a reason for the particular ones", () => {
    expect(problems({ weaknesses: [broad("heat"), { kind: "specific", source: "Fire", why: "" }] })).toEqual(["weaknesses.1.why"]);
  });
  it("wants a damage type on every attack, and extras that fit it", () => {
    expect(problems(ability({ damageType: null }))).toEqual(["abilities.0.damageType"]);
    expect(problems(ability({ extra: "burning" }))).toEqual(["abilities.0.extra"]);
    expect(problems(ability({ extra: "frozen" }))).toEqual(["abilities.0.cooldown"]);
    expect(problems(ability({ extra: "frozen", cooldown: 5 }))).toEqual([]);
    expect(problems(ability({ cost: 25, extra: "stunned", cooldown: 5 }))).toEqual(["abilities.0.cost"]);
    expect(problems(ability({ extra: "ultimate" }))).toEqual(["abilities.0.cost"]);
  });
  it("only shuts down what comes from gear", () => {
    const yellow = { weaknesses: [broad("heat"), { kind: "suppress", source: "Yellow light", why: "The ring is afraid of it." }] };
    expect(problems(yellow)).toEqual([]);
    expect(problems({ ...yellow, ...ability({ origin: "innate" }), resistance: null })).toEqual(["weaknesses.1.kind"]);
  });
  it("cannot resist what it is weak to", () => expect(problems({ resistance: { type: "heat", origin: "innate" } })).toEqual(["resistance"]));
  it("offers each type only the extras it can have", () => {
    expect(extrasFor("heat")).toContain("burning");
    expect(extrasFor("heat")).not.toContain("frozen");
    expect(EXTRA_KEYS.every((k) => !extraOf(k)!.minCooldown || extraOf(k)!.minCooldown! <= RULES.maxCooldown)).toBe(true);
  });
  it("never lets anybody ask to be immune to kinetic damage", () => {
    const ask = { kind: "type", subject: "heat", reason: "x".repeat(40), weakness: "Water", weaknessReason: "It puts them out." };
    expect(immunitySchema.safeParse(ask).success).toBe(true);
    for (const subject of ["kinetic", "toString", ""]) expect(immunitySchema.safeParse({ ...ask, subject }).success).toBe(false);
  });
});
