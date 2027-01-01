import { describe, expect, it } from "vitest";
import { IllegalMove, takeTurn, type Fighter } from "../combat-engine";
import type { Status } from "../powers";
import { RULES } from "../rules";
import { DEFAULT_RANKS, type AbilitySpec } from "../stats";
import { readSupport, type Support, type SupportKind } from "../support";
import { callOff, inReach, left, makeMove, plainLog, ready, startSkirmish, summarize, takeOut, takes, timeUp, upNow, whyNotHere, type Skirmish, type SkirmishAction, type SkirmishEvent } from "./engine";
import { SKIRMISH, winPay } from "./rules";

const attack = (over: Partial<AbilitySpec> = {}): AbilitySpec => ({ id: "hit", name: "Hit", type: "ACTIVE", attribute: "strength", cost: 10, cooldown: 0, damageType: "kinetic", extra: null, origin: "innate", sources: [], ...over });
const move = (kind: SupportKind, over: Partial<Support> = {}, more: Partial<AbilitySpec> = {}): AbilitySpec => ({ id: kind, name: kind, type: "SUPPORT", attribute: "intelligence", cost: 10, cooldown: 2, damageType: null, extra: null, origin: "innate", sources: [], support: { ...readSupport({ support: kind, reach: over.reach, lasts: over.lasts, twist: over.twist })! }, ...more });
const person = (id: string, over: Partial<Fighter> = {}): Fighter => ({
  characterId: id, name: id, stats: { strength: 20, speed: 10, intelligence: 30, durability: 20, energy: 80, combat: 10 }, rank: DEFAULT_RANKS[1], abilities: [attack()],
  hp: 290, maxHp: 290, energy: 80, maxEnergy: 80, defending: false, cooldowns: {}, weaknesses: [], resistances: [], immunity: null, statuses: [], ...over,
});
const fast = (id: string, over: Partial<Fighter> = {}) => person(id, { ...over, stats: { ...person(id).stats, speed: 30, ...over.stats } });
const names = { A: "Justice", B: "Doom" };
const team = (a: Fighter[], b: Fighter[], over: { limit?: number | null; friendlyFire?: boolean } = {}) => startSkirmish(names, { limit: null, friendlyFire: false, ...over }, { A: a, B: b });
/** Two against two, with the first side opening. */
const two = (a1: Partial<Fighter> = {}, over: Parameters<typeof team>[2] = {}) => team([fast("A1", a1), person("A2")], [person("B1"), person("B2")], over);
const go = (b: Skirmish, id: string, action: SkirmishAction = { type: "defend" }) => makeMove("e", b, id, action);
const play = (b: Skirmish, ...steps: ([string, SkirmishAction] | string)[]) => steps.reduce((now, s) => (typeof s === "string" ? go(now, s) : go(now, ...s)).battle, b);
const get = (b: Skirmish, id: string) => b.fighters.find((f) => f.characterId === id)!;
const casts = (abilityId: string, ...on: string[]): SkirmishAction => ({ type: "ability", abilityId, on });
const strike = (on: string): SkirmishAction => ({ type: "strike", on });
const types = (events: SkirmishEvent[]) => events.map((e) => e.type);
const set = (b: Skirmish, id: string, over: object) => ({ ...b, fighters: b.fighters.map((f) => (f.characterId === id ? { ...f, ...over } : f)) });
const status = (key: Status["key"], over: Partial<Status> = {}): Status => ({ key, turns: 2, ...over });

describe("whose move it is", () => {
  it("opens with the side that has the fastest person, and a tie goes to the one that was challenged", () => {
    expect(two().s).toMatchObject({ round: 1, first: "A", side: "A" });
    expect(team([person("A1")], [person("B1")]).s.first).toBe("B");
  });
  it("goes back and forth, one move at a time, and anybody who has not moved may take it", () => {
    let b = two();
    expect(upNow(b).map((f) => f.name)).toEqual(["A1", "A2"]);
    b = play(b, "A2");
    expect(upNow(b).map((f) => f.name)).toEqual(["B1", "B2"]);
    b = play(b, "B1");
    expect(upNow(b).map((f) => f.name)).toEqual(["A1"]);
    expect(() => go(b, "A2")).toThrow("A2 has already moved this round.");
    expect(() => go(b, "B2")).toThrow("It is Justice’s move.");
    b = play(b, "A1", "B2");
    expect(b.s).toMatchObject({ round: 2, side: "A" });
  });
  it("lets the bigger side finish its round when the smaller one has run out", () => {
    let b = team([fast("A1"), person("A2"), person("A3")], [person("B1")]);
    b = play(b, "A1", "B1", "A2");
    expect([b.s.round, b.s.side]).toEqual([1, "A"]);
    expect(play(b, "A3").s).toMatchObject({ round: 2, side: "A" });
  });
  it("works for every size from one against one to four against four", () => {
    for (let n = 1; n <= SKIRMISH.most; n++)
      for (let m = 1; m <= SKIRMISH.most; m++) {
        let b = team(Array.from({ length: n }, (_, i) => person(`A${i}`)), Array.from({ length: m }, (_, i) => person(`B${i}`)));
        for (let k = 0; k < (n + m) * 3; k++) b = play(b, upNow(b)[0].characterId);
        expect([n, m, b.s.round]).toEqual([n, m, 4]);
      }
  });
  it("plays one against one exactly like a duel", () => {
    const burn = attack({ id: "burn", name: "Burn", damageType: "heat", extra: "weakened", cooldown: 1 });
    const mend = move("mend", { reach: "self" });
    const make = () => [fast("A", { abilities: [burn, mend] }), person("B", { abilities: [burn, mend, attack({ id: "stop", extra: "stunned", cooldown: 5 })] })] as const;
    const [a, z] = make();
    let b = team([a], [z]);
    const script: [string, string | null][] = [["A", "burn"], ["B", "burn"], ["A", "mend"], ["B", "mend"], ["A", null], ["B", "stop"], ["B", null], ["A", "burn"], ["B", null], ["A", "mend"], ["B", "mend"]];
    const duel = new Map<string, Fighter>([["A", a], ["B", z]]);
    for (const [who, id] of script) {
      const other = who === "A" ? "B" : "A";
      const t = takeTurn("e", 1, duel.get(who)!, duel.get(other)!, id ? { type: "ability", abilityId: id } : { type: "strike" });
      duel.set(who, t.actor).set(other, t.target);
      b = play(b, [who, id ? casts(id, other) : strike(other)]);
      for (const x of ["A", "B"]) expect([who, id, x, get(b, x).hp, get(b, x).energy]).toEqual([who, id, x, duel.get(x)!.hp, duel.get(x)!.energy]);
    }
  });
  it("lets fire burn as often as in a duel, at the start of each round", () => {
    const burn = attack({ id: "burn", extra: "burning", damageType: "heat" });
    const burnt = (b: Skirmish) => {
      const got: number[] = [];
      for (let i = 0; i < 8; i++) {
        const { battle, log } = go(b, upNow(b)[0].characterId);
        got.push(...log.events.flatMap((e) => (e.type === "tick" ? [e.damage] : [])));
        b = battle;
      }
      return got.length;
    };
    const arm = (id: string) => (id === "A" ? [fast("A", { abilities: [burn] })] : [person("B", { abilities: [burn] })]);
    const b = team(arm("A"), arm("B"));
    expect(burnt(play(b, ["A", casts("burn", "B")]))).toBe(2);
    expect(burnt(play(b, "A", ["B", casts("burn", "A")])) + 1).toBe(2);
  });
});

describe("hitting", () => {
  it("aims at somebody on the other side, unless friendly fire is on", () => {
    const b = two();
    expect(inReach(b, get(b, "A1")).map((f) => f.name)).toEqual(["B1", "B2"]);
    expect(() => go(b, "A1", strike("A2"))).toThrow("Choose somebody from Doom who is still standing.");
    const open = two({}, { friendlyFire: true });
    expect(inReach(open, get(open, "A1")).map((f) => f.name)).toEqual(["B1", "B2", "A2"]);
    const { battle, log } = go(open, "A1", strike("A2"));
    expect(get(battle, "A2").hp).toBe(290 - log.hits[0].damage);
    // Hurting your own side is nothing to be proud of.
    expect(get(battle, "A1").tally.damage).toBe(0);
  });
  it("hits a whole side with a sweeping attack, and one person as usual", () => {
    const wave = attack({ id: "wave", extra: "sweeping", cooldown: 3 });
    const { log, battle } = go(two({ abilities: [wave] }), "A1", casts("wave"));
    expect(log.hits.map((h) => h.target.name)).toEqual(["B1", "B2"]);
    expect(log.energySpent).toBe(15);
    const one = go(team([fast("A1", { abilities: [wave] })], [person("B1")]), "A1", casts("wave")).log.hits[0];
    expect(one.attack.changes ?? []).toEqual([]);
    expect(log.hits[0].damage).toBeLessThan(one.damage);
    expect(get(battle, "A1").tally.damage).toBe(log.hits[0].damage * 2);
  });
  it("ends when one side has nobody left standing", () => {
    let b = set(two(), "B1", { hp: 1 });
    const first = go(b, "A1", strike("B1"));
    expect(types(first.log.events)).toContain("down");
    expect(first.battle.s.outcome).toBeNull();
    b = set(play(first.battle, "B2"), "B2", { hp: 1 });
    const { battle, log } = go(b, "A2", strike("B2"));
    expect(battle.s.outcome).toEqual({ winner: "A", how: "downed" });
    expect(log.summary?.map((r) => r.name)).toHaveLength(4);
    expect(() => go(battle, "A1")).toThrow("That fight is over.");
  });
});

describe("helping", () => {
  const healer = (kind: SupportKind, over: Partial<Support> = {}) => two({ abilities: [attack(), move(kind, over)] });
  it("heals an ally, and everybody at once", () => {
    const hurt = (b: Skirmish) => set(set(b, "A2", { hp: 100 }), "A1", { hp: 100 });
    const { battle, log } = go(hurt(healer("mend", { reach: "ally" })), "A1", casts("mend", "A2"));
    expect(get(battle, "A2").hp).toBe(100 + log.healed);
    expect(get(battle, "A1").tally.healed).toBe(log.healed);
    const all = go(hurt(healer("mend", { reach: "all" })), "A1", casts("mend"));
    expect(all.log.support!.on.map((m) => m.target.name)).toEqual(["A1", "A2"]);
    expect(get(all.battle, "B1").hp).toBe(290);
  });
  it("asks for somebody on their own side", () => {
    expect(() => go(set(healer("mend", { reach: "ally" }), "B1", { hp: 9 }), "A1", casts("mend", "B1"))).toThrow(IllegalMove);
    expect(whyNotHere(healer("mend", { reach: "ally" }), get(healer("mend", { reach: "ally" }), "A1"), move("mend", { reach: "ally" }))).toBe("At full HP");
  });
  it("gives the same number of turns to whoever has moved and whoever has not", () => {
    for (const order of [["A1", "B1", "A2", "B2"], ["A2", "B1", "A1", "B2"]]) {
      let b = set(healer("regrow", { reach: "ally", lasts: 2 }), "A2", { hp: 100 });
      for (const id of order) b = play(b, id === "A1" ? [id, casts("regrow", "A2")] : id);
      const got: number[] = [];
      for (let i = 0; i < 12; i++) {
        const { battle, log } = go(b, upNow(b)[0].characterId);
        got.push(...log.events.flatMap((e) => (e.type === "regrow" ? [e.healed] : [])));
        b = battle;
      }
      // The first one came with the round that began before this.
      expect([order, 1 + got.length]).toEqual([order, 2]);
    }
  });
  it("counts a shield for whoever put it there", () => {
    let b = play(healer("shield", { reach: "ally", lasts: 2 }), ["A1", casts("shield", "A2")]);
    const { battle, log } = go(b, "B1", strike("A2"));
    expect(log.hits[0].shielded).toBe(log.hits[0].damage);
    expect(get(battle, "A1").tally.healed).toBe(log.hits[0].damage);
    expect(get(battle, "B1").tally.damage).toBe(log.hits[0].damage);
    b = battle;
    expect(get(b, "A2").hp).toBe(290);
  });
  it("heals a whole side at the start of each round from a sanctuary, and lets it close", () => {
    let b = set(healer("haven", { lasts: 2 }), "A2", { hp: 100 });
    b = play(b, ["A1", casts("haven")], "B1", "A2");
    const round = go(b, "B2");
    expect(round.log.events).toContainEqual(expect.objectContaining({ type: "haven", side: "A", over: false, healed: [{ name: "A2", healed: expect.any(Number) }] }));
    expect(whyNotHere(set(round.battle, "A1", { cooldowns: {} }), get(round.battle, "A2"), move("haven"))).toBe("haven is still open");
    b = play(round.battle, "A1", "B1", "A2", "B2");
    expect(b.s.havens.A).toBeNull();
  });
  it("brings somebody back once, and they move from the next round on", () => {
    let b = set(healer("revive"), "A2", { state: "DOWN", hp: 0 });
    const { battle } = go(b, "A1", casts("revive", "A2"));
    expect(get(battle, "A2")).toMatchObject({ state: "IN", revived: true });
    b = play(battle, "B1", "B2");
    expect(b.s.round).toBe(2);
    expect(upNow(b).map((f) => f.name)).toEqual(["A1", "A2"]);
    b = set(set(b, "A2", { state: "DOWN", hp: 0 }), "A1", { cooldowns: {}, energy: 80 });
    expect(() => go(b, "A1", casts("revive", "A2"))).toThrow("Brought back once already");
  });
  it("frees somebody from a stun before it has cost them their move", () => {
    let b = two({ abilities: [move("cleanse", { reach: "ally" })] });
    b = set(b, "A2", { statuses: [status("stunned", { fresh: true })] });
    expect(ready(b, "A").map((f) => f.name)).toEqual(["A1"]);
    expect(() => go(b, "A2")).toThrow("A2 cannot move this round");
    const freed = play(b, ["A1", casts("cleanse", "A2")], "B1");
    expect(upNow(freed).map((f) => f.name)).toEqual(["A2"]);
    const left = play(b, "A1", "B1");
    const end = go(left, "B2");
    expect(end.log.events).toContainEqual({ type: "lost", who: "A2", status: "stunned" });
    expect(end.battle.s.round).toBe(2);
    expect(upNow(end.battle).map((f) => f.name)).toContain("A2");
  });
});

describe("stepping in", () => {
  const guarded = (over: Partial<Support> = {}) => play(two({ abilities: [attack(), move("guard", { lasts: 2, ...over })] }), ["A1", casts("guard", "A2")]);
  it("takes the next hit meant for somebody, with their own guard and a little less, and only one", () => {
    const b = guarded();
    const { battle, log } = go(b, "B1", strike("A2"));
    expect(log.hits[0]).toMatchObject({ meantFor: "A2", target: { name: "A1" } });
    expect(log.hits[0].less).toBeGreaterThan(0);
    expect(get(battle, "A2").hp).toBe(290);
    expect(get(battle, "A1").tally).toMatchObject({ stepped: 1 });
    expect(get(battle, "A1").tally.taken).toBeGreaterThanOrEqual(log.hits[0].damage);
    expect(takes(battle, get(battle, "B2"), "A2", null)).toMatchObject({ meantFor: null });
  });
  it("is over after as many turns as it says", () => {
    const b = play(guarded({ lasts: 1 }), "B1", "A2", "B2");
    expect(get(b, "A1").watch).not.toBeNull();
    expect(get(play(b, "A1"), "A1").watch).toBeNull();
    expect(get(play(guarded({ lasts: 2 }), "B1", "A2", "B2", "A1"), "A1").watch).toMatchObject({ on: "A2", turns: 1 });
  });
  it("does not stop what hits everybody, or what drains", () => {
    const b = guarded();
    const wave = attack({ id: "wave", extra: "sweeping", cooldown: 3 });
    const drain = attack({ id: "drain", extra: "draining", damageType: "magical" });
    const armed = set(b, "B1", { abilities: [wave, drain] });
    expect(go(armed, "B1", casts("wave")).log.hits.map((h) => [h.target.name, h.meantFor])).toEqual([["A1", null], ["A2", null]]);
    expect(go(armed, "B1", casts("drain", "A2")).log.hits[0]).toMatchObject({ meantFor: null, target: { name: "A2" } });
  });
  it("is called off when the bodyguard goes down, and a new one takes its place", () => {
    const b = set(guarded(), "A1", { hp: 1 });
    expect(get(go(b, "B1", strike("A1")).battle, "A1").watch).toBeNull();
    const three = team([fast("A1", { abilities: [move("guard", { lasts: 3 }, { cooldown: 0 })] }), person("A2"), person("A3")], [person("B1")]);
    const again = play(three, ["A1", casts("guard", "A2")], "B1", "A2", "A3", ["A1", casts("guard", "A3")]);
    expect(get(again, "A1").watch).toMatchObject({ on: "A3", turns: 3 });
  });
  it("lets anybody cover somebody for free, guarding until their next move", () => {
    const b = play(two(), ["A1", { type: "cover", on: "A2" }]);
    const first = go(b, "B1", strike("A2"));
    const second = go(play(first.battle, "A2"), "B2", strike("A2"));
    expect([first, second].map(({ log }) => log.hits[0].target.name)).toEqual(["A1", "A1"]);
    expect(get(second.battle, "A1")).toMatchObject({ tally: { stepped: 2 } });
    expect(get(play(second.battle, "A1"), "A1").covering).toBeNull();
    expect(() => go(play(b, "B1"), "A2", { type: "cover", on: "A1" })).toThrow("A1 is covering you already.");
  });
  it("hands a health pack to somebody on the same side", () => {
    const b = set(two(), "A2", { hp: 100 });
    const { battle, log } = go(b, "A1", { type: "item", name: "Health pack", heal: 50, on: "A2" });
    expect([get(battle, "A2").hp, log.on?.name, get(battle, "A1").tally.healed]).toEqual([150, "A2", 50]);
    expect(() => go(b, "A1", { type: "item", name: "Health pack", heal: 50 })).toThrow("A1 is already at full HP.");
    expect(() => go(set(b, "A2", { hp: 50, statuses: [status("cursed")] }), "A1", { type: "item", name: "Health pack", heal: 50, on: "A2" })).toThrow("A2 is cursed");
  });
});

describe("the clock, and giving up", () => {
  it("makes everybody who was due guard, and passes on", () => {
    const { battle, events } = timeUp(play(two(), "A1", "B1"));
    expect(events).toEqual([{ type: "missed", who: "A2" }]);
    expect(get(battle, "A2")).toMatchObject({ missed: 1, defending: true });
    expect(battle.s.side).toBe("B");
    const both = timeUp(two());
    expect(both.events).toEqual([{ type: "missed", who: "A1" }, { type: "missed", who: "A2" }]);
  });
  it("puts somebody down who has not been there three times in a row, and forgets it when they come back", () => {
    let b = two();
    for (let i = 0; i < 2; i++) b = play(timeUp(b).battle, "B1", "B2");
    expect(get(b, "A1").missed).toBe(2);
    expect(get(play(b, "A1"), "A1").missed).toBe(0);
    const { battle, events } = timeUp(play(b, "A1", "B1"));
    expect(events).toContainEqual({ type: "left", who: "A2", silent: true });
    expect(get(battle, "A2").state).toBe("DOWN");
    expect(timeUp(b).battle.s.outcome).toEqual({ winner: "B", how: "downed" });
  });
  it("lets somebody give up at any time, and the last one loses it for their side", () => {
    const b = go(two(), "B2", { type: "yield" }).battle;
    expect(get(b, "B2").state).toBe("OUT");
    expect(b.s).toMatchObject({ side: "A", outcome: null });
    expect(go(b, "B1", { type: "yield" }).battle.s.outcome).toEqual({ winner: "A", how: "downed" });
    expect(takeOut(two(), "A1").battle.s).toMatchObject({ side: "A", outcome: null });
  });
  it("goes to the side with more of its HP left when the rounds run out", () => {
    const end = (b: Skirmish) => play(b, "A1", "B1", "A2", "B2").s.outcome;
    const short = two({}, { limit: 1 });
    expect(end(set(short, "B1", { hp: 200 }))).toEqual({ winner: "A", how: "rounds" });
    expect(end(short)).toEqual({ winner: null, how: "rounds" });
    expect(two().limit).toBe(RULES.maxRounds);
    // All of them together, as a share of what they could have, so a smaller side is not behind from the start.
    expect(left(set(two(), "A1", { hp: 145 }), "A")).toBe(0.75);
  });
  it("can be called off by a moderator, with no winner", () => {
    expect(callOff(two()).s.outcome).toEqual({ winner: null, how: "called" });
  });
});

describe("how it went", () => {
  it("counts help for more than harm, and marks who did the most", () => {
    const b = two();
    get(b, "A1").tally = { ...get(b, "A1").tally, damage: 100 };
    get(b, "A2").tally = { ...get(b, "A2").tally, healed: 80 };
    expect(summarize(b).map((r) => [r.name, r.score, r.best])).toEqual([["A2", 120, true], ["A1", 100, false], ["B1", 0, false], ["B2", 0, false]]);
    expect(summarize(two()).some((r) => r.best)).toBe(false);
  });
  it("says who is on which side when it begins", () => {
    expect(plainLog("e", two(), "start")).toMatchObject({ action: "start", teams: { A: ["A1", "A2"], B: ["B1", "B2"] }, names });
  });
  it("pays thirty coins for everybody who took part, and less for one that was over at once", () => {
    expect([winPay(2, 5), winPay(4, 3), winPay(8, 12), winPay(4, 1), winPay(3, 2)]).toEqual([60, 120, 240, 40, 60]);
  });
});

describe("somebody bigger", () => {
  const mixed = (a1: Partial<Fighter> = {}, b1: Partial<Fighter> = {}) => team([fast("A1", { scale: 10, ...a1 }), person("A2", { scale: 30 })], [person("B1", { scale: 30, ...b1 }), person("B2", { scale: 10 })]);
  it("counts each hit by the two it is between", () => {
    expect(go(mixed(), "A1", strike("B1")).log.hits[0].damage).toBe(0);
    expect(go(mixed(), "A1", strike("B2")).log.hits[0].damage).toBeGreaterThan(0);
    expect(go(mixed(), "A2", strike("B1")).log.hits[0].attack.gap ?? null).toBeNull();
  });
  it("lets the smaller ones spend leverage, and keeps count", () => {
    const { battle, log } = makeMove("e", mixed(), "A1", strike("B1"), { leverage: "pierce" });
    expect([log.hits[0].damage > 0, get(battle, "A1").leverage, log.spent?.points]).toEqual([true, 3, 1]);
    expect(() => makeMove("e", mixed(), "A2", strike("B1"), { leverage: "pierce" })).toThrow(/somebody bigger/);
  });
  it("sends the gambit past a bodyguard", () => {
    const b = set(play(set(mixed(), "B2", {}), "A2", ["B2", { type: "cover", on: "B1" } as never]), "A1", {});
    const plain = makeMove("e", b, "A1", strike("B1"), { leverage: "pierce" }).log.hits[0];
    const gambit = makeMove("e", b, "A1", strike("B1"), { leverage: "gambit" }).log.hits[0];
    expect([plain.target.name, gambit.target.name]).toEqual(["B2", "B1"]);
  });
  it("makes what one of them opened worth something to everybody", () => {
    const rock = attack({ id: "rock", sources: ["Kryptonite"] });
    let b = mixed({ abilities: [rock] }, { weaknesses: [{ kind: "specific", source: "Kryptonite", why: "Always." }] });
    b = play(b, ["A1", casts("rock", "B1")]);
    expect(get(b, "B1").statuses.find((s) => s.key === "low")).toMatchObject({ down: 10 });
    b = play(b, "B1", "A2", "B2");
    expect(go(b, "A1", strike("B1")).log.hits[0].damage).toBeGreaterThan(0);
  });
  it("holds back by itself from the small ones only", () => {
    const b = team([fast("A1", { scale: 33, restraint: "NEVER" })], [person("B1", { scale: 10 }), person("B2", { scale: 33 })]);
    expect(go(b, "A1", strike("B1")).log.hits[0].attack.gap).toMatchObject({ held: true });
    expect(go(b, "A1", strike("B2")).log.hits[0].attack.gap ?? null).toBeNull();
  });
  it("keeps somebody in the fight who defies death", () => {
    const b = team([fast("A1", { scale: 33 })], [person("B1", { scale: 10, hp: 2 }), person("B2", { scale: 10 })]);
    const { battle, log } = go(b, "A1", strike("B1"));
    expect([get(battle, "B1").hp, types(log.events).includes("defied"), battle.s.outcome ?? null]).toEqual([1, true, null]);
  });
});
