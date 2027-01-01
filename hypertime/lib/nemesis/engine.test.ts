import { describe, expect, it } from "vitest";
import type { Fighter } from "../combat-engine";
import { IllegalMove, SPENT } from "../combat-engine";
import type { ExtraKey } from "../powers";
import { DEFAULT_RANKS, type AbilitySpec } from "../stats";
import { FIRST_ARENAS, readEffects } from "./arena";
import { asHero, bossAnswer, bossMove, bossStep, cluesBy, heroMove, scoreOf, startBattle, stepsFor, stop, timeUp, type Battle, type BossEvent } from "./engine";
import { blankFile, BOSS, checksOf, fileProblems, isAnswer, openFile, type ThreatFile } from "./file";
import { threatFileSchema } from "./schemas";
import { playOut } from "./forecast";

const move = (id: string, over: Partial<AbilitySpec> = {}): AbilitySpec => ({ id, name: id, type: "ACTIVE", attribute: "strength", cost: 10, cooldown: 1, damageType: "heat", extra: null, sources: [], origin: "innate", ...over });
const fighter = (id: string, over: Partial<Fighter> = {}): Fighter => ({
  characterId: id, name: id, stats: { strength: 30, speed: 20, intelligence: 10, durability: 30, energy: 60, combat: 10 }, rank: DEFAULT_RANKS[1],
  abilities: [move(`${id}-beam`)], hp: 390, maxHp: 390, energy: 60, maxEnergy: 60, defending: false, cooldowns: {}, weaknesses: [], resistances: [], immunity: null, statuses: [], ...over,
});
const villain = (over: Partial<Fighter> = {}) => fighter("Doom", { abilities: [move("Wave", { cost: 20, cooldown: 2 }), move("Jab", { damageType: "kinetic" }), move("Curse", { damageType: "magical", cost: 25 })], ...over });
const file = (over: Partial<ThreatFile> = {}): ThreatFile => ({
  tier: "BOSS", intro: "You should not have come here tonight.", defeat: "This is not over. It never is.", arena: null,
  phases: [{ name: "One", words: "", when: null, shift: null, moves: null }], telegraph: "Wave", legendary: ["Curse"],
  weakPoints: [{ name: "Cracked core", type: "electric", leaves: "weakened", phase: 1 }], goals: [], ways: [{ how: "holdout", round: 11 }], rage: null, ...over,
});
const start = (f: ThreatFile = file(), boss = villain(), heroes = [fighter("A"), fighter("B"), fighter("C")]) => startBattle(f, null, boss, heroes).battle;
const go = (b: Battle, id: string, action: Parameters<typeof heroMove>[3] = { type: "strike" }) => heroMove("e", b, id, action);
const everyone = (b: Battle, action: Parameters<typeof heroMove>[3] = { type: "defend" }) => b.heroes.filter((h) => h.state === "IN").reduce((now, h) => (now.s.outcome || now.s.side !== "HEROES" ? now : go(now, h.characterId, action).battle), b);
const types = (events: BossEvent[]) => events.map((e) => e.type);
/** A whole round in which nobody does anything. */
const quiet = (b: Battle) => bossMove("e", everyone(b), { type: "defend" }).battle;

describe("a boss fight", () => {
  it("gives the Nemesis more HP for each hero, and nothing else", () => {
    const [three, five, two] = [start(), start(file(), villain(), ["A", "B", "C", "D", "E"].map((x) => fighter(x))), start(file(), villain(), [fighter("A"), fighter("B")])];
    expect(three.boss.maxHp).toBe(390 * 3);
    expect(five.boss.maxHp).toBe(Math.round(390 * (3 + 2 * BOSS.hpEach)));
    expect(two.boss.maxHp).toBe(Math.round(390 * (3 - BOSS.hpEach)));
    expect(three.boss.stats).toEqual(villain().stats);
    expect(start(file({ tier: "ELITE" }), villain(), [fighter("A"), fighter("B")]).boss.maxHp).toBe(390 * 2);
  });

  it("lets the heroes move in any order, once each, and then the Nemesis", () => {
    let b = start();
    expect(b.s.side).toBe("HEROES");
    expect(() => bossMove("e", b, { type: "defend" })).toThrow(IllegalMove);
    b = go(b, "C").battle;
    expect(() => go(b, "C")).toThrow(/already moved/);
    b = go(b, "A").battle;
    expect(b.s.side).toBe("HEROES");
    const last = go(b, "B");
    expect(last.battle.s.side).toBe("NEMESIS");
    expect(types(last.log.events)).toContain("side");
    expect(() => go(last.battle, "A")).toThrow(/Doom's turn/);
    b = bossMove("e", last.battle, { type: "strike", on: "A" }).battle;
    expect(b.s).toMatchObject({ side: "HEROES", round: 2 });
  });

  it("opens with the Nemesis when they are faster than everybody", () => {
    const quick = start(file(), villain({ stats: { ...villain().stats, speed: 21 } }));
    expect(quick.s).toMatchObject({ side: "NEMESIS", first: "NEMESIS", round: 1 });
    const after = bossMove("e", quick, { type: "defend" }).battle;
    expect(after.s).toMatchObject({ side: "HEROES", round: 1 });
    expect(everyone(after).s).toMatchObject({ side: "NEMESIS", round: 2 });
  });

  it("changes nothing about the battle it was handed", () => {
    const b = start();
    const before = JSON.stringify(b);
    go(b, "A", { type: "ability", abilityId: "A-beam" });
    timeUp(b);
    expect(JSON.stringify(b)).toBe(before);
  });
});

describe("telegraphs", () => {
  const announced = () => bossMove("e", everyone(start()), { type: "telegraph" });
  it("cannot be used without announcing them", () => {
    expect(() => bossMove("e", everyone(start()), { type: "ability", abilityId: "Wave", on: "A" })).toThrow(/telegraphed first/);
    expect(() => bossMove("e", everyone(start()), { type: "release" })).toThrow(/Telegraph it first/);
  });
  it("cost nothing to announce, and hit everybody a turn later", () => {
    const { battle, log } = announced();
    expect(battle.boss.energy).toBe(60);
    expect(battle.s.telegraph).toMatchObject({ ability: "Wave", taken: 0 });
    expect(log.events).toContainEqual({ type: "telegraph", ability: "Wave", needed: Math.ceil(battle.boss.maxHp * BOSS.breaks) });
    const after = bossMove("e", everyone(battle), { type: "release" });
    expect(after.log.hits.map((h) => h.target.name)).toEqual(["A", "B", "C"]);
    expect(after.log.hits.every((h) => h.damage > 0 && h.attack.changes?.some((c) => c.kind === "wide"))).toBe(true);
    expect(after.log.energySpent).toBe(20);
    expect(after.battle.s.telegraph).toBeNull();
  });
  it("are broken by hitting hard enough", () => {
    const strong = [fighter("A", { stats: { ...fighter("A").stats, strength: 200 } }), fighter("B")];
    const { battle } = bossMove("e", everyone(start(file(), villain(), strong)), { type: "telegraph" });
    const hit = go(battle, "A");
    expect(hit.log.events).toContainEqual({ type: "broken", ability: "Wave", by: "A" });
    expect(hit.battle.s.telegraph).toBeNull();
    expect(() => bossMove("e", go(hit.battle, "B").battle, { type: "release" })).toThrow(IllegalMove);
  });
  it("are dropped when they do something else instead", () => {
    const { log } = bossMove("e", everyone(announced().battle), { type: "strike", on: "A" });
    expect(types(log.events)).toContain("dropped");
  });
  it("never stun a whole group at once", () => {
    const boss = villain({ abilities: [move("Wave", { cost: 20, extra: "stunned" as ExtraKey, damageType: "electric" })] });
    const b = bossMove("e", everyone(start(file({ legendary: [] }), boss)), { type: "telegraph" }).battle;
    const after = bossMove("e", everyone(b), { type: "release" }).battle;
    expect(after.heroes.flatMap((h) => h.statuses)).toEqual([]);
  });
});

describe("legendary moves", () => {
  it("wait for a hero, cost points and no energy, and work once a round", () => {
    const b = start();
    expect(() => bossAnswer("e", b, { type: "strike", on: "A" })).toThrow(/until a hero has moved/);
    const moved = go(b, "A").battle;
    const { battle, log } = bossAnswer("e", moved, { type: "ability", abilityId: "Curse", on: "A" });
    expect(log).toMatchObject({ points: 2, energySpent: 0, side: "NEMESIS" });
    expect(battle.s.points).toBe(1);
    expect(battle.boss.energy).toBe(60);
    expect(battle.s.side).toBe("HEROES");
    expect(() => bossAnswer("e", battle, { type: "ability", abilityId: "Curse", on: "A" })).toThrow(/once a round/);
    const struck = bossAnswer("e", battle, { type: "strike", on: "B" }).battle;
    expect(struck.s.points).toBe(0);
    expect(() => bossAnswer("e", struck, { type: "strike", on: "B" })).toThrow(IllegalMove);
  });
  it("come back with the Nemesis's own turn", () => {
    let b = go(start(), "A").battle;
    b = bossAnswer("e", b, { type: "strike", on: "A" }).battle;
    b = bossMove("e", go(go(b, "B").battle, "C").battle, { type: "defend" }).battle;
    expect(b.s).toMatchObject({ points: 3, used: [], open: false });
  });
  it("cannot be an attack that is not on the list", () => {
    expect(() => bossAnswer("e", go(start(), "A").battle, { type: "ability", abilityId: "Jab", on: "A" })).toThrow(/legendary/);
  });
});

describe("phases", () => {
  const two = (when: ThreatFile["phases"][number]["when"], over: Partial<ThreatFile> = {}) =>
    file({ phases: [file().phases[0], { name: "Two", words: "Enough.", when, shift: { from: "durability", to: "strength", points: 7 }, moves: ["Jab"] }], ...over });
  it("begin when they are hurt enough, and only move points around", () => {
    let b = start(two({ on: "hp", at: 90 }), villain({ statuses: [{ key: "burning", turns: 2, tick: 3 }], energy: 10 }), [fighter("A", { stats: { ...fighter("A").stats, strength: 250 } }), fighter("B")]);
    const { battle, log } = go(b, "A");
    expect(log.events).toContainEqual({ type: "phase", name: "Two", words: "Enough." });
    expect(battle.boss.stats).toMatchObject({ durability: 23, strength: 37 });
    expect(Object.values(battle.boss.stats).reduce((x, y) => x + y, 0)).toBe(Object.values(villain().stats).reduce((x, y) => x + y, 0));
    expect(battle.boss.statuses).toEqual([]);
    expect(battle.boss.energy).toBe(25);
    b = go(battle, "B").battle;
    expect(() => bossMove("e", b, { type: "ability", abilityId: "Curse", on: "B" })).toThrow(/not in use in this phase/);
    expect(bossMove("e", b, { type: "ability", abilityId: "Jab", on: "B" }).log.move).toBe("Jab");
  });
  it("can wait for a round, a landed attack or an objective", () => {
    expect(quiet(start(two({ on: "round", at: 2 }))).s.phase).toBe(1);
    const landed = bossMove("e", everyone(start(two({ on: "landed", ability: "Jab" }))), { type: "ability", abilityId: "Jab", on: "A" }).battle;
    expect(landed.s.phase).toBe(1);
    const goals = start(two({ on: "goals", at: 1 }, { goals: [{ name: "Cut the power", attribute: "strength", size: 1 }] }));
    expect(go(go(goals, "A", { type: "work", goal: 0 }).battle, "B", { type: "work", goal: 0 }).battle.s.phase).toBe(1);
  });
  it("can be begun early by whoever plays them, on their own turn", () => {
    const b = start(two({ on: "hp", at: 20 }));
    expect(() => bossStep("e", b)).toThrow(/heroes' turn/);
    const { battle } = bossStep("e", everyone(b));
    expect(battle.s).toMatchObject({ phase: 1, side: "NEMESIS" });
    expect(() => bossStep("e", battle)).toThrow(/last phase/);
  });
});

describe("weak points", () => {
  const zap = [fighter("A", { abilities: [move("Zap", { damageType: "electric" })] }), fighter("B", { abilities: [move("Shot", { damageType: "kinetic", extra: "precise" as ExtraKey })] }), fighter("C")];
  it("take half as much again from the right attack, and from a precise one", () => {
    const b = start(file(), villain(), zap);
    const [zapped, shot, plain] = [go(b, "A", { type: "ability", abilityId: "Zap" }), go(b, "B", { type: "ability", abilityId: "Shot" }), go(b, "C", { type: "ability", abilityId: "C-beam" })];
    expect(zapped.log.hits[0].spot).toBe("Cracked core");
    expect(shot.log.hits[0].spot).toBe("Cracked core");
    expect(plain.log.hits[0].spot).toBeNull();
    expect(zapped.log.hits[0].attack.changes).toContainEqual({ kind: "spot", label: "Cracked core", by: BOSS.weakPoint });
    expect(zapped.battle.boss.statuses.map((s) => s.key)).toContain("weakened");
    expect(zapped.battle.s.spots).toBe(1);
  });
  it("can open up later", () => {
    const f = file({ phases: [file().phases[0], { name: "Two", words: "", when: { on: "hp", at: 10 }, shift: null, moves: null }], weakPoints: [{ ...file().weakPoints[0], phase: 2 }] });
    expect(go(start(f, villain(), zap), "A", { type: "ability", abilityId: "Zap" }).log.hits[0].spot).toBeNull();
  });
  it("end it once they have been hit often enough", () => {
    let b = start(file({ ways: [{ how: "spot", hits: 4 }] }), villain(), zap);
    expect(b.s.spotsNeed).toBe(12);
    b = { ...b, s: { ...b.s, spots: 11 } };
    expect(go(b, "A", { type: "ability", abilityId: "Zap" }).battle.s.outcome).toEqual({ winner: "HEROES", how: "spot" });
  });
});

describe("what heroes can do besides hitting", () => {
  it("work on an objective, faster with one of their two best attributes", () => {
    const f = file({ goals: [{ name: "Cut the power", attribute: "energy", size: 1 }, { name: "Clear the street", attribute: "combat", size: 1 }], ways: [{ how: "goals" }] });
    expect(stepsFor(fighter("A"), "energy")).toBe(2);
    expect(stepsFor(fighter("A"), "combat")).toBe(1);
    let b = start(f);
    expect(b.s.need).toEqual([3, 3]);
    b = go(b, "A", { type: "work", goal: 0 }).battle;
    const second = go(b, "B", { type: "work", goal: 0 });
    expect(second.log.work).toMatchObject({ steps: 1, done: 3, need: 3 });
    expect(types(second.log.events)).toContain("goal");
    expect(second.battle.boss.statuses.map((s) => s.key)).toContain("exposed");
    expect(() => go(second.battle, "C", { type: "work", goal: 0 })).toThrow(/done already/);
    b = { ...second.battle, s: { ...second.battle.s, done: [3, 2] } };
    expect(go(b, "C", { type: "work", goal: 1 }).battle.s.outcome).toEqual({ winner: "HEROES", how: "goals" });
  });
  it("cover somebody, and take what was meant for them", () => {
    let b = go(start(), "A", { type: "cover", on: "B" }).battle;
    expect(() => go(b, "B", { type: "cover", on: "A" })).toThrow(/covering you/);
    expect(() => go(b, "C", { type: "cover", on: "B" })).toThrow(/already/);
    b = go(go(b, "B").battle, "C").battle;
    const { log, battle } = bossMove("e", b, { type: "strike", on: "B" });
    expect(log.hits[0]).toMatchObject({ meantFor: "B", target: { name: "A" } });
    expect(battle.heroes[0].tally.covered).toBe(1);
  });
  it("help somebody up, once", () => {
    let b = start();
    b = go({ ...b, heroes: b.heroes.map((h) => (h.characterId === "B" ? { ...h, hp: 0, state: "DOWN" as const } : h)) }, "A", { type: "help", on: "B" }).battle;
    expect(b.heroes[1]).toMatchObject({ state: "IN", hp: Math.ceil(390 * BOSS.helpUp), helped: true, moved: 1 });
    b = { ...b, heroes: b.heroes.map((h) => (h.characterId === "B" ? { ...h, hp: 0, state: "DOWN" as const } : h)) };
    expect(() => go(b, "C", { type: "help", on: "B" })).toThrow(/once already/);
  });
  it("answer a riddle, but not in the first round", () => {
    const f = file({ ways: [{ how: "riddle", question: "What has keys and opens nothing?", answer: "A piano\nthe keyboard", clues: ["It is loud.", "It has 88 of them."] }] });
    let b = start(f);
    expect(() => go(b, "A", { type: "answer", text: "piano" })).toThrow(/round 2/);
    b = quiet(b);
    expect(go(b, "A", { type: "answer", text: "A map" }).log.guess).toEqual({ text: "A map", right: false });
    expect(go(b, "A", { type: "answer", text: "KEYBOARD!" }).battle.s.outcome).toEqual({ winner: "HEROES", how: "riddle" });
    const third = bossMove("e", everyone(b), { type: "defend" });
    expect(third.log.events).toContainEqual({ type: "clue", text: "It is loud." });
    expect([1, 2, 3, 4, 5, 9].map((r) => cluesBy(r, 2))).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it("give somebody else a health pack, or leave", () => {
    let b = start();
    b = { ...b, heroes: b.heroes.map((h) => (h.characterId === "B" ? { ...h, hp: 100 } : h)) };
    const healed = go(b, "A", { type: "item", name: "Health pack", heal: 100, on: "B" });
    expect(healed.log).toMatchObject({ healed: 100, on: { name: "B", hp: 200 } });
    expect(() => go(b, "A", { type: "item", name: "Health pack", heal: 100 })).toThrow(/full HP/);
    b = go(b, "A", { type: "leave" }).battle;
    expect(b.heroes[0].state).toBe("OUT");
    b = go(b, "B", { type: "leave" }).battle;
    expect(go(b, "C", { type: "leave" }).battle.s.outcome).toEqual({ winner: "NEMESIS", how: "abandoned" });
  });
});

describe("stopping a Nemesis", () => {
  const cold = ["A", "B", "C"].map((x) => fighter(x, { abilities: [move(`${x}-ice`, { damageType: "electric", extra: "stunned" as ExtraKey })] }));
  it("works once in each phase, and takes their turn and their telegraph", () => {
    let b = bossMove("e", everyone(start(file(), villain(), cold)), { type: "telegraph" }).battle;
    const first = go(b, "A", { type: "ability", abilityId: "A-ice" });
    expect(types(first.log.events)).toContain("broken");
    expect(() => bossAnswer("e", first.battle, { type: "strike", on: "A" })).toThrow(/stopped/);
    b = go(first.battle, "B", { type: "defend" }).battle;
    const last = go(b, "C", { type: "defend" });
    // Their turn went by, so it is the next round already.
    expect(last.log.events).toContainEqual({ type: "lost", who: "Doom", status: "stunned" });
    expect(last.battle.s).toMatchObject({ side: "HEROES", round: 3 });
    expect(go(last.battle, "B", { type: "ability", abilityId: "B-ice" }).log.events).toContainEqual({ type: "status", who: "Doom", status: "stunned", shrugged: true });
  });
});

describe("the clock", () => {
  it("guards for a hero once, and takes them out the second time running", () => {
    let b = go(start(), "A").battle;
    b = timeUp(b).battle;
    expect(b.s.side).toBe("NEMESIS");
    expect(b.heroes.map((h) => h.missed)).toEqual([0, 1, 1]);
    expect(b.heroes[1].defending).toBe(true);
    b = go(bossMove("e", b, { type: "defend" }).battle, "B").battle;
    const { battle, events } = timeUp(b);
    expect(battle.heroes.map((h) => h.state)).toEqual(["IN", "IN", "OUT"]);
    expect(events).toContainEqual({ type: "left", who: "C", silent: true });
  });
  it("ends it with no winner when the Nemesis is silent twice running", () => {
    let b = timeUp(everyone(start())).battle;
    expect(b.s).toMatchObject({ side: "HEROES", round: 2, misses: 1, outcome: null });
    expect(bossMove("e", everyone(b), { type: "defend" }).battle.s.misses).toBe(0);
    b = timeUp(everyone(b)).battle;
    expect(b.s.outcome).toEqual({ winner: null, how: "silence" });
  });
});

describe("how it ends", () => {
  it("is won by the heroes who bring them down, and lost by the ones who all go down", () => {
    const weak = start(file(), villain({ hp: 5, maxHp: 5 }), [fighter("A"), fighter("B")]);
    expect(go(weak, "A").battle.s.outcome).toEqual({ winner: "HEROES", how: "beaten" });
    let b = start(file(), villain(), [fighter("A", { hp: 1 }), fighter("B", { hp: 1 })]);
    b = go(go(b, "A").battle, "B").battle;
    b = bossMove("e", b, { type: "strike", on: "A" }).battle;
    expect(b.heroes[0].state).toBe("DOWN");
    b = go(b, "B").battle;
    expect(bossMove("e", b, { type: "strike", on: "B" }).battle.s.outcome).toEqual({ winner: "NEMESIS", how: "downed" });
  });
  it("is won by holding out only with half of them standing", () => {
    let b = start(file({ ways: [{ how: "holdout", round: 11 }] }));
    b = { ...b, s: { ...b.s, round: 11 }, heroes: b.heroes.map((h) => ({ ...h, moved: 10 })) };
    expect(quiet(b).s.outcome).toEqual({ winner: "HEROES", how: "holdout" });
    const alone = { ...b, heroes: b.heroes.map((h, i) => (i ? { ...h, hp: 0, state: "DOWN" as const } : h)) };
    expect(quiet(alone).s.outcome).toBeNull();
  });
  it("goes to a Nemesis who is still there after the last round", () => {
    let b = start(file({ ways: [{ how: "goals" }], goals: [{ name: "Cut the power", attribute: "energy", size: 4 }] }));
    b = { ...b, s: { ...b.s, round: BOSS.lastRound }, heroes: b.heroes.map((h) => ({ ...h, moved: BOSS.lastRound - 1 })) };
    expect(quiet(b).s.outcome).toEqual({ winner: "NEMESIS", how: "outlasted" });
  });
  it("can be stopped from outside, once", () => {
    const b = stop(start(), "retreat");
    expect(b.s.outcome).toEqual({ winner: null, how: "retreat" });
    expect(() => stop(b, "called")).toThrow(/over/);
    expect(() => go(b, "A")).toThrow(/over/);
  });
});

describe("somebody new", () => {
  it("comes in with the next round, and there is more of everything against them", () => {
    let b = start(file({ ways: [{ how: "spot", hits: 4 }], goals: [{ name: "Cut the power", attribute: "energy", size: 2 }] }));
    b.boss.hp = b.boss.maxHp / 2;
    b.arriving = [asHero(fighter("D"))];
    b = everyone(b);
    expect(b.heroes).toHaveLength(3);
    const { battle, log } = bossMove("e", b, { type: "defend" });
    expect(log.events).toContainEqual({ type: "joined", who: "D" });
    expect(battle.heroes[3]).toMatchObject({ name: "D", moved: 1 });
    expect(battle.boss.maxHp).toBe(Math.round(390 * (3 + BOSS.hpEach)));
    expect(battle.boss.hp / battle.boss.maxHp).toBeCloseTo(0.5, 2);
    expect(battle.s.need).toEqual([8]);
    expect(battle.s.spotsNeed).toBe(16);
    expect(go(battle, "D").battle.heroes[3].moved).toBe(2);
  });
});

describe("arenas and the breaking point", () => {
  const place = (key: string) => FIRST_ARENAS.find((a) => a.key === key)!;
  const at = (key: string, heroes = [fighter("A"), fighter("B")], f = file()) => startBattle(f, place(key), villain(), heroes).battle;
  it("treat both sides the same", () => {
    const zap = [fighter("A", { abilities: [move("Zap", { damageType: "electric" })] }), fighter("B")];
    const none = start(file({ weakPoints: [] }), villain(), zap);
    const wet = at("flooded", zap, file({ weakPoints: [] }));
    expect(go(wet, "A", { type: "ability", abilityId: "Zap" }).log.hits[0].damage).toBeGreaterThan(go(none, "A", { type: "ability", abilityId: "Zap" }).log.hits[0].damage);
    const aimed = [fighter("A", { abilities: [move("Shot", { extra: "precise" as ExtraKey })] }), fighter("B")];
    expect(() => go(at("blackout", aimed), "A", { type: "ability", abilityId: "Shot" })).toThrow(/do not work here/);
    const low = at("phantom");
    low.heroes[0].hp = 10;
    expect(() => go(low, "B", { type: "item", name: "Health pack", heal: 50, on: "A" })).toThrow(/Nothing heals/);
  });
  it("wear everybody down, but never decide it", () => {
    let b = at("warzone");
    b = { ...b, s: { ...b.s, round: 5 }, heroes: b.heroes.map((h) => ({ ...h, moved: 4, hp: 2 })) };
    const after = quiet(b);
    expect(after.heroes.map((h) => h.hp)).toEqual([1, 1]);
    expect(after.boss.hp).toBeLessThan(after.boss.maxHp);
    expect(after.s.outcome).toBeNull();
  });
  it("only accept effects from the list", () => {
    for (const a of FIRST_ARENAS) expect(readEffects(a.effects)).toEqual(a.effects);
    expect(readEffects([{ kind: "type", type: "soap", by: 50 }, { kind: "status", status: "stunned", every: 2 }, { kind: "tick", share: 90, from: 1 }, { kind: "win" }])).toEqual([]);
  });
  it("hits harder and guards less at breaking point", () => {
    const f = file({ rage: 7 });
    const calm = start(f);
    const raging = { ...calm, s: { ...calm.s, raging: true } };
    expect(go(raging, "A").log.hits[0].damage).toBeGreaterThan(go(calm, "A").log.hits[0].damage);
    const strike = (b: Battle) => bossMove("e", everyone(b), { type: "strike", on: "A" }).log.hits[0].damage;
    expect(strike(raging)).toBeGreaterThan(strike(calm));
    const sixth = { ...calm, s: { ...calm.s, round: 6 }, heroes: calm.heroes.map((h) => ({ ...h, moved: 5 })) };
    const seventh = bossMove("e", everyone(sixth), { type: "defend" });
    expect(types(seventh.log.events)).toContain("rage");
    expect(seventh.battle.s.points).toBe(4);
  });
  it("lets an ultimate be used up for good", () => {
    const boss = villain({ abilities: [move("Wave", { cost: 20, extra: "ultimate" as ExtraKey, cooldown: 3 }), move("Curse", { damageType: "magical" })], energy: 60 });
    let b = bossMove("e", everyone(start(file(), boss)), { type: "telegraph" }).battle;
    b = bossMove("e", everyone(b), { type: "release" }).battle;
    expect(b.boss.cooldowns.Wave).toBe(SPENT);
    expect(() => bossMove("e", everyone(b), { type: "telegraph" })).toThrow(/Used up/);
  });
});

describe("a threat file", () => {
  const who = { name: "Doom", stats: villain().stats, abilities: villain().abilities, weaknesses: [] };
  const problems = (over: Partial<ThreatFile>, subject = who) => fileProblems(file(over), subject).map((p) => p.message);
  const phase = (at: number) => ({ name: "Next", words: "", when: { on: "hp" as const, at }, shift: null, moves: null });
  it("accepts a good one", () => {
    expect(fileProblems(file(), who)).toEqual([]);
    expect(threatFileSchema.parse(file())).toEqual(file());
    expect(checksOf(file(), who).every((c) => c.ok)).toBe(true);
  });
  it("is Elite or Boss, and nothing above that", () => {
    expect(threatFileSchema.safeParse({ ...file(), tier: "RAID_BOSS" }).success).toBe(false);
  });
  it("keeps to the limits of its tier", () => {
    const first = file().phases[0];
    expect(problems({ phases: [first, phase(75), phase(50), phase(25)] })).toContain("A Boss has at most 3 phases.");
    expect(problems({ tier: "ELITE", ways: [{ how: "holdout", round: 10 }], phases: [first, phase(75), phase(50)] })).toContain("An Elite has at most 2 phases.");
    expect(problems({ tier: "ELITE", ways: [{ how: "holdout", round: 10 }, { how: "spot", hits: 4 }] })).toContain("An Elite has at most 1 other way to be stopped.");
    expect(problems({ legendary: ["Curse", "Jab", "Wave"], telegraph: null })).toContain("At most 2 attacks can be legendary.");
    expect(problems({ tier: "ELITE", ways: [{ how: "holdout", round: 10 }], legendary: ["Curse", "Jab"] })[0]).toMatch(/cost 3 points/);
    expect(problems({ phases: [first, phase(40), phase(60)] })).toContain("This has to be lower than the phase before it.");
    expect(problems({ rage: 3 })[0]).toMatch(/before round 7/);
  });
  it("needs a way to win without force, and something to exploit", () => {
    expect(problems({ ways: [] })[0]).toMatch(/at least one other way/);
    expect(problems({ weakPoints: [] })[0]).toMatch(/no weakness on their sheet/);
    expect(problems({ weakPoints: [] }, { ...who, weaknesses: [{ kind: "broad", type: "cold" }] as never })).toEqual([]);
    expect(checksOf(file({ weakPoints: [], ways: [] }), who).filter((c) => !c.ok).map((c) => c.key)).toEqual(["ways", "weakness"]);
  });
  it("only uses attacks that are on the sheet, and keeps ultimates special", () => {
    expect(problems({ telegraph: "Laser" })[0]).toMatch(/no attack called Laser/);
    expect(problems({ legendary: ["Wave"] })[0]).toMatch(/telegraphed, so it cannot be legendary/);
    expect(problems({ telegraph: null }, { ...who, abilities: [move("Wave", { extra: "ultimate" as ExtraKey }), move("Curse", { cost: 25 })] })[0]).toMatch(/an ultimate, so it has to be/);
  });
  it("moves points without adding any", () => {
    const shift = (points: number, to: "speed" | "strength" = "speed") => problems({ phases: [{ ...file().phases[0], shift: { from: "strength", to, points } }] });
    expect(shift(7)).toEqual([]);
    expect(shift(8)[0]).toMatch(/At most 7 points/);
    expect(shift(3, "strength")[0]).toMatch(/two different attributes/);
  });
  it("wants a plan that takes a while to stop", () => {
    const goal = (size: 1 | 2 | 3 | 4) => ({ name: "Cut the power", attribute: "energy" as const, size });
    expect(problems({ ways: [{ how: "goals" }], goals: [goal(3)] })[0]).toMatch(/7 to 10 rounds/);
    expect(problems({ ways: [{ how: "goals" }], goals: [goal(3), goal(4)] })).toEqual([]);
    expect(problems({ goals: [goal(1)] })).toEqual([]);
    expect(problems({ goals: [goal(4), goal(4), goal(4)] })[0]).toMatch(/This is 12/);
  });
  it("never gives the answer away", () => {
    const riddle = file({ ways: [{ how: "riddle", question: "What has keys and opens nothing?", answer: "piano", clues: ["Loud.", ""] }] });
    expect(JSON.stringify(openFile(riddle))).not.toMatch(/piano|Loud/);
    expect(isAnswer("The Joker\njoker", "  JOKER! ")).toBe(true);
    expect(isAnswer("piano", "")).toBe(false);
  });
  it("starts out from their sheet", () => {
    expect(blankFile({ ...who, abilities: [move("Small"), move("End", { extra: "ultimate" as ExtraKey })] }).telegraph).toBe("End");
  });
});

describe("balance", () => {
  it("is a fair fight against equals, and not against somebody far above them", () => {
    const equal = playOut(file(), null, villain(), ["A", "B", "C"].map((x) => fighter(x)));
    expect(equal.rounds).toBeGreaterThan(5);
    expect(equal.rounds).toBeLessThan(20);
    const giant = villain({ stats: { strength: 200, speed: 150, intelligence: 100, durability: 200, energy: 150, combat: 100 }, hp: 2200, maxHp: 2200, energy: 150, maxEnergy: 150 });
    expect(playOut(file(), null, giant, ["A", "B", "C"].map((x) => fighter(x))).winner).toBe("NEMESIS");
  });
  it("counts every kind of help", () => {
    const b = start();
    const none = { damage: 0, work: 0, spots: 0, covered: 0, helped: 0, solved: 0, moves: 0 };
    expect(scoreOf(b, { ...none, covered: 2, helped: 1, moves: 3 })).toBe(16);
    expect(scoreOf(b, { ...none, damage: b.boss.maxHp })).toBe(100);
    expect(scoreOf(b, { ...none, solved: 1, moves: 1 })).toBe(26);
  });
});

describe("somebody bigger", () => {
  const herald = { scale: 30, abilities: [move("Wave", { cost: 20, cooldown: 2 }), move("Jab", { damageType: "kinetic" }), move("Curse", { damageType: "magical", cost: 25 })] };
  const big = (over: Partial<Fighter> = {}) => villain({ ...herald, ...over });
  const small = (id: string, over: Partial<Fighter> = {}) => fighter(id, { scale: 10, ...over });
  const team = () => [small("A"), small("B"), small("C")];

  it("lets a plain hit do nothing to them, and a weak point through", () => {
    const shock = move("shock", { damageType: "electric" });
    const b = start(file(), big(), [small("A", { abilities: [shock] }), small("B"), small("C")]);
    expect(go(b, "B").log.hits[0]).toMatchObject({ damage: 0, attack: { gap: { shallow: true } } });
    const hit = go(b, "A", { type: "ability", abilityId: "shock" }).log.hits[0];
    expect(hit.attack.gap).toMatchObject({ way: { how: "spot" } });
    expect(hit.damage).toBeGreaterThan(0);
  });
  it("counts a Nemesis who is smaller than a hero as ready for them, and only for them", () => {
    const b = start(file(), big({ scale: 20 }), [small("A", { scale: 33 }), small("B"), small("C")]);
    expect(go(b, "A").log.hits[0].attack.gap ?? null).toBeNull();
    expect(go(b, "B").log.hits[0].attack.gap).toMatchObject({ gap: 10 });
  });
  it("gives the heroes leverage and a plan, and the Nemesis none", () => {
    const b = start(file(), big(), team());
    const spent = heroMove("e", b, "A", { type: "strike" }, { leverage: "pierce" });
    expect(spent.log.hits[0].damage).toBeGreaterThan(0);
    expect(spent.battle.heroes.find((h) => h.characterId === "A")!.leverage).toBe(3);
    const ready = go(spent.battle, "B", { type: "prepare" }).battle;
    expect(ready.heroes.find((h) => h.characterId === "B")!.statuses.map((s) => s.key)).toContain("prepared");
    expect(() => heroMove("e", start(file(), villain(), [fighter("A"), fighter("B")]), "A", { type: "strike" }, { leverage: "pierce" })).toThrow(/somebody bigger/);
  });
  it("lets a hero with three in hand stay standing", () => {
    const b = start(file(), big({ restraint: "RUTHLESS" }), [small("A", { hp: 2 }), small("B"), small("C")]);
    const after = bossMove("e", everyone(b), { type: "strike", on: "A" });
    expect(after.battle.heroes.find((h) => h.characterId === "A")).toMatchObject({ hp: 1, leverage: 1, state: "IN" });
    expect(types(after.log.events)).toContain("defied");
  });
  it("brings them a step closer when an objective is done", () => {
    const b = start(file({ goals: [{ name: "Cut the power", attribute: "strength", size: 1 }] }), big(), team());
    const done = go(go(b, "A", { type: "work", goal: 0 }).battle, "B", { type: "work", goal: 0 });
    expect(done.log.events.find((e) => e.type === "low")).toMatchObject({ source: "Cut the power" });
    expect(done.battle.boss.statuses.find((s) => s.key === "low")).toMatchObject({ down: 10 });
  });
});
