import { describe, expect, it } from "vitest";
import type { StatBlock } from "../attributes";
import { IllegalMove, takeTurn, type CombatAction, type Fighter } from "../combat-engine";
import { extraOf } from "../powers";
import { DEFAULT_RANKS, maxEnergy, maxHp, resolveAttack, type AbilitySpec } from "../stats";
import { MOST, suggestion, usualScale } from "./canon";
import { isUnderdog, leverageOf, lower, whyNoPlan, whyNotHow } from "./deeds";
import { crossGap, gapBetween, holdsBack, type Sized } from "./gap";
import { mismatch, mismatchLines, toolsAgainst } from "./match";
import { ALL_SCALES, apart, beyondPlayers, isScale, LEVERAGE, might, PLAIN_SCALE, qualityOf, SCALE, scaleName, SCALES, startingLeverage, stepOf, toScale, type Effort } from "./rules";
import { gapLine, gapTitle, gapTone, scaleEvent, spentLine } from "./words";

const ability = (id: string, over: Partial<AbilitySpec> = {}): AbilitySpec => ({ id, name: id, type: "ACTIVE", attribute: "combat", cost: 10, cooldown: 1, damageType: "kinetic", extra: null, origin: "innate", sources: [], ...over });
const STAVE = ability("Bo staff");
const ROCK = ability("Kryptonite batarang", { damageType: "radiation", origin: "gear", sources: ["Kryptonite"] });
const TORCH = ability("Spellbook", { damageType: "magical", attribute: "intelligence" });
const PUNCH = ability("Haymaker", { attribute: "strength", extra: "stunned", cost: 20, cooldown: 3 });
/** 99 points, the way every new character starts. */
const SKILLED: StatBlock = { strength: 12, speed: 18, intelligence: 24, durability: 12, energy: 15, combat: 18 };
const STRONG: StatBlock = { strength: 24, speed: 18, intelligence: 9, durability: 24, energy: 15, combat: 9 };

function fighter(name: string, scale: number | undefined, stats: StatBlock = SKILLED, over: Partial<Fighter> = {}): Fighter {
  const rank = DEFAULT_RANKS[0];
  const abilities = over.abilities ?? [STAVE, ROCK, TORCH];
  const hp = maxHp(stats, rank);
  return { characterId: name, name, stats, rank, abilities, hp, maxHp: hp, energy: 60, maxEnergy: maxEnergy(stats, abilities), defending: false, cooldowns: {}, weaknesses: [], resistances: [], immunity: null, statuses: [], scale, ...over };
}
const robin = (over: Partial<Fighter> = {}, scale: number | undefined = 10) => fighter("Robin", scale, SKILLED, over);
const superman = (over: Partial<Fighter> = {}, scale: number | undefined = 33) =>
  fighter("Superman", scale, STRONG, { abilities: [PUNCH], restraint: "NEVER", weaknesses: [{ kind: "specific", source: "Kryptonite", why: "Always has been." }, { kind: "broad", type: "magical", why: "No defence." }], ...over });
/** Somewhere for events to go. */
const NOBODY = { push: () => 0 };
const go = (a: Fighter, b: Fighter, action: CombatAction, how: Effort = {}) => takeTurn("fight", 1, a, b, action, how);
const use = (a: AbilitySpec): CombatAction => ({ type: "ability", abilityId: a.id });
const STRIKE: CombatAction = { type: "strike" };

describe("the ladder", () => {
  it("has six steps of three, named in plain words", () => {
    expect(ALL_SCALES).toHaveLength(18);
    expect(ALL_SCALES).toEqual([...ALL_SCALES].sort((a, b) => a - b));
    expect(SCALES.map((s) => s.label)).toEqual(["Civilian", "Street", "Metahuman", "Herald", "Cosmic", "Abstract"]);
    expect([scaleName(10), scaleName(13), scaleName(27), scaleName(-3)]).toEqual(["Street", "Street, high", "Herald, low", "Civilian, low"]);
    for (const s of ALL_SCALES) expect(toScale(stepOf(s), qualityOf(s))).toBe(s);
    expect([isScale(10), isScale(11), isScale("10"), isScale(56)]).toEqual([true, false, false, false]);
  });
  it("lets players go as far as Herald", () => {
    expect([MOST, beyondPlayers(MOST), beyondPlayers(37)]).toEqual([33, false, true]);
  });
  it("gives the smallest the most leverage", () => {
    expect(SCALES.map((_, i) => startingLeverage(i * 10))).toEqual([5, 4, 3, 2, 1, 0]);
  });
  it("says how far apart two are", () => {
    expect([apart(4), apart(8), apart(13), apart(14), apart(17), apart(-23), apart(24), apart(50)]).toEqual(["a little", "one step", "one step", "two steps", "two steps", "two steps", "three steps", "five steps"]);
  });
});

describe("somebody smaller", () => {
  const hit = (from: number, to: number, strike = false) => crossGap({ from: { scale: from }, to: { scale: to }, net: 40, full: 200, strike, equalizer: false, weak: null, spot: null, how: {}, guarded: false, wide: 1 });

  it("changes nothing between two of the same size, or when nobody has a scale", () => {
    expect(hit(10, 10)).toEqual({ damage: 40, log: null });
    expect(crossGap({ from: {}, to: {}, net: 40, full: 200, strike: false, equalizer: false, weak: null, spot: null, how: {}, guarded: false, wide: 1 })).toEqual({ damage: 40, log: null });
  });
  it("loses a little inside a step, half one step down, nearly everything two steps down, and everything beyond", () => {
    expect([hit(10, 13).damage, hit(7, 13).damage]).toEqual([35, 31]);
    expect([hit(10, 20).damage, hit(10, 23).damage, hit(10, 20, true).damage]).toEqual([20, 20, 20]);
    expect([hit(10, 27).damage, hit(10, 33).damage]).toEqual([2, 2]); // a tenth, and never more than 1% of 200
    expect(hit(10, 33, true)).toMatchObject({ damage: 0, log: { by: 0, shallow: true } });
    expect([hit(10, 37).damage, hit(0, 33).damage]).toEqual([0, 0]);
  });
  it("never gains by being smaller", () => {
    for (const to of ALL_SCALES) {
      const all = ALL_SCALES.map((from) => hit(from, to).damage);
      expect(all).toEqual([...all].sort((a, b) => a - b));
    }
  });
});

describe("Robin and Superman", () => {
  it("lets a punch do nothing at all", () => {
    const { log, target } = go(robin(), superman(), STRIKE);
    expect([log.damage, target.hp]).toEqual([0, superman().hp]);
    expect(gapTitle(log.attack!.gap!)).toBe("It does nothing");
    expect(gapLine(log.attack!.gap!, "Robin", "Superman")).toBe("Superman is two steps bigger. A plain hit means nothing to them.");
  });
  it("lets an ability scratch him, and leaves nothing behind", () => {
    const burn = ability("Fire bomb", { extra: "burning", damageType: "heat" });
    const { log, target } = go(robin({ abilities: [burn] }), superman(), use(burn));
    expect(log.damage).toBeLessThanOrEqual(Math.floor(superman().maxHp * SCALE.tenthMost));
    expect(target.statuses).toEqual([]);
  });
  it("lets Kryptonite through, for at least a tenth of his HP, and brings him low", () => {
    const big = superman();
    const { log, target } = go(robin(), big, use(ROCK));
    expect(log.damage).toBeGreaterThanOrEqual(Math.ceil(big.maxHp * SCALE.weakFloor));
    expect(log.damage).toBeLessThanOrEqual(Math.floor(big.maxHp * SCALE.through.specific));
    expect(log.attack!.gap).toMatchObject({ way: { how: "weakness" }, low: { by: 10, source: "Kryptonite" } });
    expect(target.statuses.find((s) => s.key === "low")).toMatchObject({ down: 10 });
    expect(log.events!.find((e) => e.type === "low")).toMatchObject({ who: "Superman" });
    // While he is low, half of everything gets through, and even a punch counts for something.
    expect(gapBetween(robin(), target)).toBe(13);
    expect(go(robin(), target, STRIKE).log.damage).toBeGreaterThan(0);
  });
  it("lets him stand up again after two turns", () => {
    let big = go(robin(), superman(), use(ROCK)).target;
    for (let i = 0; i < 2; i++) big = go(big, robin(), { type: "defend" }).actor;
    expect(big.statuses).toEqual([]);
  });
  it("lets any weakness through, and only the particular one brings him low", () => {
    const { log, target } = go(robin(), superman(), use(TORCH));
    expect(log.attack!.gap).toMatchObject({ by: 1, way: { how: "weakness" } });
    expect(log.attack!.gap!.low).toBeUndefined();
    expect(target.statuses).toEqual([]);
  });
  it("takes no more from him than its share, however much somebody has trained", () => {
    const master = robin({ stats: { strength: 120, speed: 120, intelligence: 200, durability: 60, energy: 100, combat: 200 } });
    const big = superman();
    expect(go(master, big, use(ROCK)).log.damage).toBe(Math.floor(big.maxHp * SCALE.through.specific));
    expect(go(master, big, use(TORCH)).log.damage).toBe(Math.floor(big.maxHp * SCALE.through.broad));
    expect(go(master, big, use(STAVE)).log.damage).toBe(Math.floor(big.maxHp * SCALE.tenthMost));
  });
  it("lets training make up for one step, and never for two", () => {
    const trained: StatBlock = { strength: 60, speed: 60, intelligence: 60, durability: 60, energy: 60, combat: 120 };
    const meta = fighter("Cyborg", 20, STRONG);
    expect(go(robin({ stats: trained }), meta, use(STAVE)).log.damage).toBeGreaterThan(go(meta, robin({ stats: trained }), use(STAVE)).log.damage);
    expect(go(robin({ stats: trained }), superman(), STRIKE).log.damage).toBe(0);
  });
});

describe("an equalizer and a plan", () => {
  const net = ability("Inertron net", { extra: "equalizer" });
  it("gets an equalizer through, for its share", () => {
    const big = superman();
    const { log } = go(robin({ abilities: [net] }), big, use(net));
    expect(log.attack!.gap).toMatchObject({ way: { how: "equalizer" } });
    expect(log.damage).toBeLessThanOrEqual(Math.floor(big.maxHp * SCALE.through.equalizer));
    expect(extraOf("equalizer")!.minCooldown).toBeGreaterThan(0);
  });
  it("does nothing for somebody who is big already", () => {
    const lobo = fighter("Lobo", 33, STRONG, { abilities: [net] });
    expect(go(lobo, fighter("Darkseid", 50, STRONG), use(net)).log.attack!.gap!.way).toBeUndefined();
  });
  it("makes the next attack count in full, once in a fight", () => {
    const ready = go(robin(), superman(), { type: "prepare" });
    expect(ready.actor.defending).toBe(true);
    const plain = go(robin(), superman(), use(STAVE)).log.damage;
    const planned = go(ready.actor, superman(), use(STAVE));
    expect(planned.log.damage).toBeGreaterThan(plain);
    expect(planned.log.attack!.gap).toMatchObject({ way: { how: "prepared" } });
    expect(planned.actor.statuses.some((s) => s.key === "prepared")).toBe(false);
    expect(() => go(planned.actor, superman(), { type: "prepare" })).toThrow(/Once in a fight/);
  });
  it("waits for the attack, whatever else happens first", () => {
    const ready = go(robin(), superman(), { type: "prepare" }).actor;
    expect(go(ready, superman(), { type: "defend" }).actor.statuses.some((s) => s.key === "prepared")).toBe(true);
  });
  it("is only for the smaller one", () => {
    expect(() => go(superman(), robin(), { type: "prepare" })).toThrow(IllegalMove);
    expect(whyNoPlan(robin(), [fighter("Nightwing", 13)])).toBe("Only against somebody bigger");
  });
});

describe("leverage", () => {
  const less = (points: number) => robin({ leverage: points });
  it("is only there against somebody a step bigger", () => {
    expect(isUnderdog(robin(), [superman()])).toBe(true);
    expect(isUnderdog(robin(), [fighter("Batman", 13)])).toBe(false);
    expect(() => go(robin(), fighter("Batman", 13), use(STAVE), { leverage: "pierce" })).toThrow(/somebody bigger/);
  });
  it("pierces the gap for one", () => {
    const { log, actor } = go(robin(), superman(), use(STAVE), { leverage: "pierce" });
    expect(log.attack!.gap).toMatchObject({ way: { how: "pierce" } });
    expect([leverageOf(actor), spentLine(log.spent!)]).toEqual([3, "Pierce the gap: 1 leverage spent, 3 left"]);
  });
  it("ignores the guard for two", () => {
    const big = superman({ defending: true });
    const [pierce, brilliance] = (["pierce", "brilliance"] as const).map((leverage) => go(robin(), big, use(STAVE), { leverage }).log.damage);
    expect(brilliance).toBeGreaterThan(pierce);
  });
  it("puts everything into the gambit, and nothing stops it", () => {
    const big = superman({ statuses: [{ key: "shielded", turns: 3, soak: 500 }] as never });
    const { log, actor, target } = go(robin(), big, use(STAVE), { leverage: "gambit" });
    expect([log.spent!.points, leverageOf(actor)]).toEqual([4, 0]);
    expect(target.hp).toBe(big.hp - log.damage);
    expect(log.damage).toBeGreaterThan(go(robin(), superman(), use(STAVE), { leverage: "brilliance" }).log.damage);
  });
  it("turns the tide and still leaves a move", () => {
    const sick = robin({ energy: 2, statuses: [{ key: "poisoned", turns: 2 }, { key: "regenerating", turns: 2, heal: 5 }] as never });
    const { log, actor } = go(sick, superman(), { type: "defend" }, { leverage: "tide" });
    expect(actor.statuses.map((s) => s.key)).toEqual(["regenerating"]);
    expect(actor.energy).toBeGreaterThan(2 + Math.ceil(sick.maxEnergy * SCALE.tide) - 1);
    expect(log.events!.map((e) => e.type)).toContain("tide");
  });
  it("adds the Spotlight to any of the others", () => {
    const plain = go(robin(), superman(), use(STAVE), { leverage: "pierce" });
    const lit = go(robin(), superman(), use(STAVE), { leverage: "pierce", spotlight: true });
    expect(lit.log.damage).toBeGreaterThan(plain.log.damage);
    expect(lit.log.spent).toMatchObject({ key: "pierce", spotlight: true, points: 2, left: 2 });
  });
  it("runs out", () => {
    expect(() => go(less(1), superman(), use(STAVE), { leverage: "brilliance" })).toThrow(/Takes 2, and there is 1 left/);
    expect(() => go(less(0), superman(), use(STAVE), { leverage: "pierce" })).toThrow(/No leverage left/);
    expect(whyNotHow(less(4), [superman()], { leverage: "pierce" }, { attack: false })).toBe("That goes with an attack");
    expect(whyNotHow(less(1), [superman()], { leverage: "gambit" }, { attack: true })).toMatch(/Takes 2/);
  });
  it("keeps somebody standing with three in hand, once", () => {
    const nearly = robin({ hp: 3 });
    const { target, log } = go(superman({ restraint: "RUTHLESS" }), nearly, use(PUNCH));
    expect([target.hp, leverageOf(target), log.winnerId]).toEqual([1, 1, null]);
    expect(log.events!.find((e) => e.type === "defied")).toMatchObject({ who: "Robin" });
    expect(go(superman({ restraint: "RUTHLESS" }), target, STRIKE).log.winnerId).toBe("Superman");
  });
  it("is there again in full in the next fight, and every price fits what somebody has", () => {
    expect(leverageOf(robin())).toBe(4);
    for (const { cost } of Object.values(LEVERAGE)) expect(cost).toBeLessThanOrEqual(startingLeverage(33));
  });
});

describe("somebody bigger", () => {
  it("hits harder, up to half as hard again", () => {
    const hit = (from: number) => crossGap({ from: { scale: from, restraint: "LAST" }, to: { scale: 10 }, net: 40, full: 1000, strike: false, equalizer: false, weak: null, spot: null, how: { hold: false }, guarded: false, wide: 1 });
    expect([hit(13).damage, hit(20).damage]).toEqual([43, 50]);
    expect(hit(30).log!.by).toBe(SCALE.biggerMost);
  });
  it("holds back alone when they never kill, and not against somebody near them", () => {
    const { log, target } = go(superman(), robin(), use(PUNCH));
    expect(log.attack!.gap).toMatchObject({ held: true });
    expect(log.damage).toBeLessThanOrEqual(Math.floor(target.maxHp * SCALE.quarter));
    expect(go(superman(), fighter("Cyborg", 20), use(PUNCH)).log.attack!.gap!.held).toBeUndefined();
    expect(go(superman({ restraint: "LAST" }), robin(), use(PUNCH)).log.attack!.gap!.held).toBeUndefined();
  });
  it("can choose either, whatever they usually do", () => {
    expect(holdsBack(superman({ restraint: "RUTHLESS" }), robin(), { hold: true })).toBe(true);
    const out = go(superman(), robin(), use(PUNCH), { hold: false }).log;
    expect(out.attack!.gap).toMatchObject({ allOut: true, broke: true });
    expect(out.damage).toBeGreaterThanOrEqual(Math.ceil(robin().maxHp * SCALE.quarter));
    expect(go(superman({ restraint: "LAST" }), robin(), use(PUNCH), { hold: false }).log.attack!.gap!.broke).toBeUndefined();
  });
  it("is not a knockout by itself", () => {
    expect(go(superman(), robin(), STRIKE, { hold: false }).target.hp).toBeGreaterThan(0);
  });
  it("cannot hold back from somebody the same size", () => {
    expect(() => go(superman(), fighter("Diana", 33), STRIKE, { hold: true })).toThrow(/nothing to hold back from/);
  });
});

describe("brought low, and moved by the staff", () => {
  it("never puts somebody below the smaller one, and never adds up", () => {
    const big = superman({}, 20);
    lower(big, 20, "Yellow", [robin()], NOBODY);
    expect(gapBetween(robin(), big)).toBe(0);
    lower(big, 10, "Kryptonite", [robin()], NOBODY);
    expect(big.statuses).toHaveLength(1);
    expect(big.statuses[0]).toMatchObject({ down: 20 });
  });
  it("means nothing when nobody is smaller", () => {
    const big = superman();
    lower(big, 10, "Kryptonite", [fighter("Zod", 33)], NOBODY);
    expect(big.statuses).toEqual([]);
  });
  it("counts what the staff changed for one fight", () => {
    const under = superman({ shift: -20 });
    expect(go(robin(), under, STRIKE).log.damage).toBeGreaterThan(0);
    expect(gapBetween(robin(), under)).toBe(3);
  });
  it("counts people in a fight from before scales as the same size", () => {
    const [a, b] = [robin({}, undefined), superman({}, undefined)];
    const old = (x: Fighter): Fighter => ({ ...x, scale: undefined });
    expect(go(old(a), old(b), STRIKE).log.attack!.gap ?? null).toBeNull();
  });
});

describe("might", () => {
  it("doubles with every step above Street", () => {
    expect([might(99, 10), might(99, 20), might(99, 30), might(100, 0)]).toEqual([99, 198, 396, 50]);
  });
  it("puts a new Superman above a trained Robin until Robin has more than four times the points", () => {
    expect(might(99, 33)).toBeGreaterThan(might(400, 10));
    expect(might(600, 10)).toBeGreaterThan(might(99, 33));
  });
});

describe("before a fight", () => {
  const big = { name: "Superman", scale: 33 };
  const small = { name: "Robin", scale: 10 };
  it("warns when one side is a step bigger, whichever it is", () => {
    expect(mismatch([small], [big])).toEqual({ big, small, gap: 23 });
    expect(mismatch([big], [small])).toEqual({ big, small, gap: 23 });
    expect(mismatch([small], [{ name: "Batman", scale: 13 }])).toBeNull();
    // It is the biggest of each side that counts: one friend as big as they are is enough.
    expect(mismatch([small, { name: "Diana", scale: 33 }], [big])).toBeNull();
    expect(mismatch([small], [])).toBeNull();
  });
  it("says what it means, and what there is to spend", () => {
    const [first, then] = mismatchLines(mismatch([small], [big])!);
    expect(first).toBe("Superman is Herald, high, and Robin is Street. That makes Superman two steps bigger.");
    expect(then).toContain("Robin starts with 4 leverage");
  });
  it("finds who has something that works", () => {
    expect(toolsAgainst(robin(), superman()).map((t) => t.attack)).toEqual(["Kryptonite batarang", "Spellbook"]);
    expect(toolsAgainst(robin({ abilities: [STAVE] }), superman())).toEqual([]);
  });
});

describe("the built-in list", () => {
  it("knows people by their real name, their alias, or both", () => {
    expect(usualScale({ name: "Clark Kent", alias: "Superman" })).toMatchObject({ scale: 33, restraint: "NEVER" });
    expect(usualScale({ name: "Dick Grayson", alias: "Nightwing" })).toMatchObject({ scale: 10 });
    expect(usualScale({ name: "Superman" })?.scale).toBe(33);
    expect(usualScale({ name: "Slade Wilson", alias: "Deathstroke" })).toMatchObject({ scale: 13, restraint: "RUTHLESS" });
  });
  it("does not take an original character for somebody else", () => {
    expect(usualScale({ name: "Mara Voss", alias: "Raven", original: true })).toBeNull();
    expect(usualScale({ name: "Mara Voss", alias: "Nightfall" })).toBeNull();
  });
  it("never suggests more than a player can have, or an NPC needs", () => {
    expect(suggestion({ name: "Dream", alias: "Dream of the Endless", kind: "CANON", isNpc: false })?.scale).toBeLessThanOrEqual(MOST);
    expect(suggestion({ name: "Alfred Pennyworth", isNpc: true })?.scale).toBeLessThan(PLAIN_SCALE);
  });
});

describe("in words", () => {
  const said = (r: ReturnType<typeof go>, from = "Robin", to = "Superman") => [gapTone(r.log.attack!.gap!), gapLine(r.log.attack!.gap!, from, to)];
  it("tells good news from bad", () => {
    expect(said(go(robin(), superman(), use(ROCK)))[0]).toBe("through");
    expect(said(go(robin(), superman(), STRIKE))[0]).toBe("lost");
    expect(said(go(superman(), robin(), use(PUNCH)), "Superman", "Robin")[0]).toBe("held");
    expect(said(go(superman(), robin(), use(PUNCH), { hold: false }), "Superman", "Robin")[1]).toContain("They always said they never would");
  });
  it("has a sentence for everything that happens between", () => {
    expect(scaleEvent({ type: "low", who: "Superman", by: 10, source: "Kryptonite" })).toBe("Kryptonite brings Superman low. For two turns they are one step closer to everybody smaller.");
    expect(scaleEvent({ type: "defied", who: "Robin" })).toContain("1 HP");
    expect(scaleEvent({ type: "tide", who: "Robin", energy: 0 })).not.toContain("energy");
  });
});

it("gives the same answer on the sheet as in a fight", () => {
  const sized: Sized = superman();
  expect(gapBetween(robin(), sized)).toBe(23);
  expect(resolveAttack(robin(), superman(), ROCK).damage).toBe(go(robin(), superman(), use(ROCK)).log.damage);
});
