import { describe, expect, it } from "vitest";
import { IllegalMove, takeTurn, type CombatAction, type Fighter } from "./combat-engine";
import { castSupport, foresee, give, gives, previewOf, reachOf, shelter, strengthOf, unfocus, whyNoSupport, wound, type Member, type Moving } from "./mending";
import { bestow, statusName, type Status } from "./powers";
import { RULES } from "./rules";
import { characterSchema } from "./schemas";
import { DEFAULT_RANKS, energyCost, type AbilitySpec } from "./stats";
import { readSupport, type Support, type SupportKind } from "./support";
import { mendedLines, supportHeadline, supportLine } from "./support-words";

const support = (kind: SupportKind, over: Partial<Support> = {}): Support => ({ ...readSupport({ support: kind, reach: over.reach, lasts: over.lasts, twist: over.twist })!, ...over });
const move = (kind: SupportKind, over: Partial<Support> = {}, more: Partial<Moving> = {}): Moving => ({ id: kind, name: kind, type: "SUPPORT", attribute: "intelligence", cost: 10, cooldown: 2, damageType: null, extra: null, origin: "innate", sources: [], support: support(kind, over)!, ...more });
const hitter = (over: Partial<AbilitySpec> = {}): AbilitySpec => ({ id: "hit", name: "Hit", type: "ACTIVE", attribute: "strength", cost: 10, cooldown: 0, damageType: "kinetic", extra: null, origin: "innate", sources: [], ...over });
const person = (id: string, over: Partial<Member> = {}): Member => ({
  characterId: id, name: id, stats: { strength: 20, speed: 10, intelligence: 30, durability: 20, energy: 60, combat: 10 }, rank: DEFAULT_RANKS[1], abilities: [],
  hp: 290, maxHp: 290, energy: 60, maxEnergy: 60, defending: false, cooldowns: {}, weaknesses: [], resistances: [], immunity: null, statuses: [], ...over,
});
/** 30 Intelligence, 9 from the rank, 10 energy and 4 for each of two turns of waiting. */
const FORCE = 30 + 9 + 18;
const cast = (caster: Member, a: Moving, side: Member[] = [caster], on: Member[] = []) => castSupport({ caster, a, side, on });
const turn = (actor: Fighter, target: Fighter, action: CombatAction) => takeTurn("e", 1, actor, target, action);
const use = (id: string): CombatAction => ({ type: "ability", abilityId: id });
const status = (key: Status["key"], over: Partial<Status> = {}): Status => ({ key, turns: 2, ...over });

describe("healing at once", () => {
  it("is worked out from the sheet, and never goes over full HP", () => {
    const me = person("A", { hp: 100 });
    const a = move("mend", { reach: "self" });
    const { log } = cast(me, a);
    expect(log.force).toBe(FORCE);
    expect(log.on[0].healed).toBe(Math.floor(FORCE * 0.8 * 0.9));
    expect(me.hp).toBe(100 + log.on[0].healed);
    const nearly = person("B", { hp: 285 });
    expect(cast(nearly, a).log.on[0].healed).toBe(5);
  });
  it("reaches one ally, yourself and one, two, everybody, or whoever is hurt the most", () => {
    const side = () => [person("A", { hp: 200 }), person("B", { hp: 100 }), person("C", { hp: 50 }), person("D", { hp: 0, state: "DOWN" })];
    const who = (reach: Support["reach"], on: string[] = []) => {
      const s = side();
      return cast(s[0], move("mend", { reach }), s, s.filter((m) => on.includes(m.characterId))).log.on.map((m) => m.target.name);
    };
    expect(who("ally", ["B"])).toEqual(["B"]);
    expect(who("both", ["B"])).toEqual(["A", "B"]);
    expect(who("pick", ["B", "C"])).toEqual(["B", "C"]);
    expect(who("all")).toEqual(["A", "B", "C"]);
    expect(who("worst")).toEqual(["C"]);
    const s = side();
    expect(reachOf(s[0], move("mend", { reach: "ally" }), s).from.map((m) => m.name)).toEqual(["B", "C"]);
  });
  it("does more when its moment comes", () => {
    const on = (hp: number, twist: Support["twist"]) => {
      const [a, b] = [person("A"), person("B", { hp })];
      return cast(a, move("mend", { reach: "ally", twist }), [a, b], [b]).log.on[0].healed;
    };
    const plain = on(100, null);
    expect(on(100, "triage")).toBe(Math.floor(FORCE * 0.8 * 1.5));
    expect(on(200, "triage")).toBe(plain);
    expect(on(60, "lastHope")).toBe(Math.floor(FORCE * 0.8 * 1.75));
    expect(on(100, "lastHope")).toBe(plain);
    expect(on(100, "steady")).toBe(Math.floor(FORCE * 0.8 * 1.5));
    const weak = person("W", { hp: 100 });
    expect(cast(weak, move("mend", { reach: "self", twist: "defiant" })).log.on[0].healed).toBe(Math.floor(FORCE * 0.8 * 0.9 * 1.5));
  });
  it("turns half of what does not fit into a shield, if it is that kind", () => {
    const me = person("A", { hp: 280 });
    const { log } = cast(me, move("mend", { reach: "self", twist: "overflowing" }));
    const over = Math.floor(FORCE * 0.8 * 0.9) - 10;
    expect(log.on[0]).toMatchObject({ healed: 10, gave: [{ status: "shielded", amount: Math.floor(over / 2), turns: 2 }] });
    expect(me.statuses).toMatchObject([{ key: "shielded", hp: Math.floor(over / 2) }]);
  });
  it("does more for the blessed, half for the necrotic and nothing for the cursed", () => {
    const heal = (...statuses: Status[]) => give(person("A", { hp: 100, statuses }), 40).healed;
    expect([heal(), heal(status("blessed")), heal(status("necrotic")), heal(status("cursed")), heal(status("blessed"), status("necrotic"))]).toEqual([40, 50, 20, 0, 25]);
  });
  it("blesses once the healing itself is done", () => {
    const me = person("A", { hp: 100 });
    const { log } = cast(me, move("mend", { reach: "self", twist: "blessing" }));
    expect(log.on[0].changes).toEqual([]);
    expect(me.statuses).toMatchObject([{ key: "blessed", turns: 3 }]);
  });
});

describe("what it leaves with them", () => {
  it("gives HP back at the start of each turn, and is over when it says", () => {
    const a = person("A", { hp: 100, abilities: [move("regrow", { reach: "self", lasts: 3 })] });
    const b = person("B");
    const each = Math.floor(FORCE * 0.35 * 0.9);
    let now = turn(a, b, use("regrow"));
    expect(now.actor.hp).toBe(100);
    const got: number[] = [];
    for (let i = 0; i < 5; i++) {
      now = turn(now.target, now.actor, { type: "defend" });
      got.push(...now.log.events!.flatMap((e) => (e.type === "regrow" && e.who === "A" ? [e.healed] : [])));
    }
    // Only every other turn is the one before A's own.
    expect(got).toEqual([each, each, each]);
    expect([now.actor, now.target].find((f) => f.name === "A")!.hp).toBe(100 + 3 * each);
  });
  it("is wasted at full HP, and stops when they are down", () => {
    const a = person("A", { statuses: [status("regenerating", { heal: 20 })] });
    expect(turn(person("B"), a, { type: "defend" }).log.events).toEqual([]);
    const weak = person("A", { hp: 5, statuses: [status("regenerating", { heal: 20 })] });
    const killed = turn(person("B"), weak, { type: "strike" });
    expect(killed.log.winnerId).toBe("B");
    expect(killed.target.hp).toBe(0);
  });
  it("puts a shield in front of the damage", () => {
    const shielded = (hp: number) => person("A", { statuses: [status("shielded", { hp, full: hp })] });
    const big = shielded(50);
    expect(wound(big, 30)).toMatchObject({ lost: 0, shielded: 30 });
    expect([big.hp, big.statuses[0].hp]).toEqual([290, 20]);
    expect(wound(big, 30)).toMatchObject({ lost: 10, shielded: 20 });
    expect([big.hp, big.statuses]).toEqual([280, []]);
    const hit = turn(person("B"), shielded(5), { type: "strike" });
    expect(hit.log.shielded).toBe(5);
    expect(hit.target.hp).toBe(290 - (hit.log.damage - 5));
  });
  it("lets a shield run out, with nobody any worse for it", () => {
    const a = person("A", { abilities: [move("shield", { reach: "self", lasts: 1 })] });
    const cast = turn(a, person("B"), use("shield"));
    expect(cast.actor.statuses).toMatchObject([{ key: "shielded", turns: 1 }]);
    const after = turn(turn(cast.target, cast.actor, { type: "defend" }).target, cast.target, { type: "defend" });
    expect(after.actor).toMatchObject({ hp: 290, statuses: [] });
  });
  it("turns the next hit into HP, once, and never out of nothing", () => {
    const ready = () => person("A", { hp: 200, statuses: [status("absorbing", { hp: 30 })] });
    const a = ready();
    expect(wound(a, 20)).toMatchObject({ lost: 20, returned: 20 });
    expect([a.hp, a.statuses]).toEqual([200, []]);
    const big = ready();
    expect(wound(big, 50)).toMatchObject({ lost: 50, returned: 30 });
    const immune = ready();
    expect(wound(immune, 0)).toMatchObject({ lost: 0, returned: 0 });
    expect(immune.statuses).toEqual([]);
    const burning = ready();
    expect(wound(burning, 10, false).returned).toBe(0);
    expect(burning.statuses).toHaveLength(1);
    const falls = person("A", { hp: 10, statuses: [status("absorbing", { hp: 30 })] });
    expect(wound(falls, 50)).toMatchObject({ lost: 10, returned: 0 });
  });
  it("never adds up: the better one counts, for the longer time", () => {
    expect(bestow([status("shielded", { hp: 50, turns: 1 })], status("shielded", { hp: 20, turns: 3 }))).toEqual([{ key: "shielded", hp: 50, turns: 3 }]);
    expect(bestow([status("regenerating", { heal: 5 })], status("regenerating", { heal: 9, turns: 1 }))).toEqual([{ key: "regenerating", heal: 9, turns: 2 }]);
  });
});

describe("taking things away", () => {
  it("takes away the newest, as many as it is strong", () => {
    const me = person("A", { statuses: [status("weakened"), status("bleeding", { tick: 4 }), status("poisoned", { tick: 3 }), status("blessed")] });
    const { log } = cast(me, move("cleanse", { reach: "self" }));
    expect(log.on[0].removed).toEqual(["poisoned", "bleeding"]);
    expect(me.statuses.map((s) => s.key)).toEqual(["weakened", "blessed"]);
    const all = person("A", { statuses: [status("weakened"), status("bleeding"), status("poisoned"), status("exposed"), status("cursed")] });
    cast(all, move("cleanse", { reach: "self", twist: "thorough" }));
    expect(all.statuses).toEqual([]);
  });
  it("is refused when there is nothing to take away, so no energy is lost", () => {
    const a = person("A", { abilities: [move("cleanse", { reach: "self" })] });
    expect(() => turn(a, person("B"), use("cleanse"))).toThrow("Nothing to take away");
  });
});

describe("for the others", () => {
  it("brings somebody back once, and only somebody who is down", () => {
    const [a, b, c] = [person("A"), person("B", { hp: 0, state: "DOWN" }), person("C", { hp: 20 })];
    const a2 = move("revive");
    expect(reachOf(a, a2, [a, b, c]).from).toEqual([b]);
    const { log } = cast(a, a2, [a, b, c], [b]);
    expect(b).toMatchObject({ state: "IN", revived: true, hp: FORCE });
    expect(log.on[0].healed).toBe(FORCE);
    Object.assign(b, { state: "DOWN", hp: 0 });
    expect(whyNoSupport(a, a2, [a, b, c])).toBe("Brought back once already");
    expect(whyNoSupport(a, a2, [a, c])).toBe("Nobody is down");
  });
  it("never brings them back with more than half, or less than a tenth", () => {
    const back = (intelligence: number) => {
      const [a, b] = [person("A", { stats: { ...person("A").stats, intelligence } }), person("B", { hp: 0, state: "DOWN", maxHp: 290 })];
      cast(a, move("revive"), [a, b], [b]);
      return b.hp;
    };
    expect(back(500)).toBe(145);
    expect(back(-20)).toBe(29);
  });
  it("gives a quarter of their own HP away, and never the last of it", () => {
    const [a, b] = [person("A"), person("B", { hp: 50 })];
    const { log } = cast(a, move("sacrifice", { reach: "ally" }), [a, b], [b]);
    expect(log.paid).toBe(72);
    expect(a.hp).toBe(290 - 72);
    expect(b.hp).toBe(50 + Math.floor(FORCE * 0.35 + 72 * 0.8));
    const low = person("A", { hp: 29 });
    expect(whyNoSupport(low, move("sacrifice", { reach: "ally" }), [low, b])).toBe("Too hurt to give any HP away");
  });
  it("opens one sanctuary at a time", () => {
    const [a, b] = [person("A", { hp: 100 }), person("B", { hp: 0, state: "DOWN" })];
    const { haven } = cast(a, move("haven", { lasts: 2 }), [a, b]);
    expect(haven).toMatchObject({ who: "A", turns: 2, heal: Math.floor(FORCE * 0.3) });
    expect(whyNoSupport(a, move("haven"), [a, b], { haven })).toBe("haven is still open");
    const first = shelter(haven!, [a, b]);
    expect(first.healed).toEqual([{ name: "A", healed: haven!.heal }]);
    expect(first.left).toMatchObject({ turns: 1 });
    expect(shelter(first.left!, [a, b]).left).toBeNull();
  });
  it("has nobody to choose in a duel, where a sanctuary is for yourself", () => {
    const moves = [move("guard"), move("revive"), move("sacrifice"), move("mend", { reach: "ally" }), move("haven", { lasts: 2 })];
    const a = person("A", { hp: 100, abilities: moves });
    for (const id of ["guard", "sacrifice", "mend"]) expect(() => turn(a, person("B"), use(id))).toThrow("Nobody else on your side");
    expect(() => turn(a, person("B"), use("revive"))).toThrow("Nobody is down");
    expect(turn(a, person("B"), use("haven")).actor.statuses).toMatchObject([{ key: "regenerating", turns: 2 }]);
  });
});

describe("what gets in the way of it", () => {
  it("does nothing for a healer who cannot stand what it is made of", () => {
    const a = person("A", { hp: 100, abilities: [move("mend", { reach: "self" }, { sources: ["Yellow light"] })], weaknesses: [{ kind: "suppress", source: "yellow light", why: "" }] });
    const { log, actor } = turn(a, person("B"), use("mend"));
    expect(log.support).toMatchObject({ stopped: "yellow light", on: [] });
    expect([actor.hp, actor.energy]).toEqual([100, 50]);
    expect(supportLine("A", "mend", log.support!)).toBe("A reaches for mend, and nothing comes. Yellow light shuts it down.");
  });
  it("is switched off with the rest of their gear", () => {
    const a = person("A", { hp: 100, abilities: [move("mend", { reach: "self" }, { origin: "gear" })], statuses: [status("suppressed")] });
    expect(() => turn(a, person("B"), use("mend"))).toThrow("Switched off this turn");
  });
  it("cannot pick anybody out while blinded, or step in while restrained", () => {
    const [a, b] = [person("A", { statuses: [status("blinded"), status("restrained")] }), person("B", { hp: 50 })];
    expect(whyNoSupport(a, move("mend", { reach: "ally" }), [a, b])).toBe("Cannot pick anybody out while blinded");
    expect(whyNoSupport(a, move("mend", { reach: "all" }), [a, b])).toBeNull();
    expect(whyNoSupport(a, move("guard"), [a, b])).toBe("Cannot step in while restrained");
  });
  it("loses a turn to a stun, while what is on them goes on", () => {
    const a = person("A", { hp: 100, statuses: [status("regenerating", { heal: 10, turns: 3 })] });
    const { log, target } = turn(person("B", { abilities: [hitter({ extra: "stunned", cooldown: 5 })] }), a, use("hit"));
    expect(log.again).toBe(true);
    expect(log.events!.map((e) => e.type)).toEqual(["status", "regrow", "lost"]);
    expect(target.hp).toBe(100 - log.damage + 10);
  });
  it("ends when whoever concentrates on it takes a heavy hit", () => {
    const b = person("B", { statuses: [status("regenerating", { heal: 9, by: "A", focused: true }), status("shielded", { hp: 9, by: "A" })] });
    const a = person("A");
    expect(unfocus(a, 36, [a, b])).toBe(false);
    expect(unfocus(a, 37, [a, b])).toBe(true);
    expect(b.statuses.map((s) => s.key)).toEqual(["shielded"]);
  });
  it("stops drained HP as well, and nobody drains what is immune", () => {
    const drain = hitter({ extra: "draining", damageType: "magical" });
    const a = person("A", { hp: 100, abilities: [drain] });
    const plain = turn(a, person("B"), use("hit"));
    expect(plain.log.healed).toBe(Math.floor(plain.log.damage / 3));
    expect(turn({ ...a, statuses: [status("cursed")] }, person("B"), use("hit")).log.healed).toBe(0);
    expect(turn(a, person("B", { immunity: { kind: "type", type: "magical" } }), use("hit")).log).toMatchObject({ damage: 0, healed: 0 });
    expect(() => turn(person("A", { hp: 100, statuses: [status("cursed")] }), person("B"), { type: "item", name: "Pack", heal: 50 })).toThrow(IllegalMove);
  });
});

describe("the sheet", () => {
  const sheet = (ability: Record<string, unknown>) =>
    characterSchema.safeParse({
      name: "Somebody", kind: "ORIGINAL", backstory: "x".repeat(90), stats: { strength: 10, speed: 10, intelligence: 30, durability: 10, energy: 30, combat: 9 }, weaknesses: [{ kind: "broad", type: "heat", why: "" }],
      abilities: [{ name: "A helping hand", description: "Somebody feels better.", type: "SUPPORT", attribute: "intelligence", cost: 10, cooldown: 2, support: "mend", reach: "self", ...ability }],
    });
  const wrong = (ability: Record<string, unknown>) => sheet(ability).error?.issues.map((i) => `${String(i.path.at(-1))}: ${i.message}`) ?? [];
  it("takes a support move, and keeps an old sheet valid", () => {
    expect(wrong({})).toEqual([]);
    expect(wrong({ type: "ACTIVE", damageType: "heat", support: undefined, reach: undefined })).toEqual([]);
  });
  it("says what is missing", () => {
    expect(wrong({ support: null })).toEqual(["support: Choose what it does."]);
    expect(wrong({ support: "guard", reach: "self", lasts: 1 })).toEqual(["reach: Choose who it is for."]);
    expect(wrong({ support: "shield", lasts: 9 })).toEqual(["lasts: It can last 1 to 3 turns."]);
    expect(wrong({ twist: "thorough" })).toEqual(["twist: That does not go with mend."]);
    expect(wrong({ twist: "triage", extra: "ultimate", cost: 20, cooldown: 5 })).toContain("twist: Choose one extra.");
    expect(wrong({ extra: "burning" })).toContain("extra: Only attacks can do that.");
    expect(wrong({ cost: 2, cooldown: 0 })).toEqual(["cost: Mend costs at least 5.", "cooldown: Mend needs a cooldown of at least 1 turn."]);
    expect(wrong({ cost: 28, twist: "triage" })).toEqual(["cost: Costs 32 energy with everything added, and the character has 30."]);
  });
  it("counts attacks and support moves together", () => {
    const three = characterSchema.safeParse({ ...sheet({}).data!, abilities: Array.from({ length: 4 }, (_, i) => ({ ...sheet({}).data!.abilities[0], name: `Move ${i}` })) });
    expect(three.error?.issues.map((i) => i.message)).toContain("A character can have at most 3 attacks and support moves together.");
  });
  it("adds the price of the twist, and shows the same number a fight comes to", () => {
    expect(energyCost(move("mend", { twist: "triage" }))).toBe(14);
    const a = move("mend", { reach: "ally" });
    const [me, them] = [person("A"), person("B", { hp: 100 })];
    expect(previewOf(a, me).big).toBe(`+${strengthOf(me, a)} HP`);
    expect(foresee(me, a, [me, them], ["B"]).on[0].healed).toBe(strengthOf(me, a));
    expect(them.hp).toBe(100);
    expect(gives(foresee(me, a, [me, them], ["B"]), "B")).toBe(`+${strengthOf(me, a)} HP`);
  });
  it("has words for every kind", () => {
    const [a, b, c] = [person("A", { hp: 200, statuses: [status("burning", { tick: 3 })] }), person("B", { hp: 100, statuses: [status("burning", { tick: 3 })] }), person("C", { hp: 0, state: "DOWN" })];
    const words = (kind: SupportKind, over: Partial<Support> = {}, on: Member[] = []) => {
      const side = structuredClone([a, b, c]);
      const m = move(kind, over, { name: "Light" });
      expect(previewOf(m, a).big.length).toBeGreaterThan(3);
      return supportLine("A", "Light", cast(side[0], m, side, side.filter((x) => on.some((o) => o.characterId === x.characterId))).log);
    };
    expect(words("mend", { reach: "both" }, [b])).toBe("A uses Light on B and themselves. A: +27 HP. B: +27 HP.");
    expect(words("regrow", { reach: "ally" }, [b])).toBe("A uses Light on B. 19 HP at the start of each turn, for 3 turns.");
    expect(words("shield", { reach: "all" })).toBe("A uses Light on everybody on their side. A: a shield that takes 20 damage, for 2 turns. B: a shield that takes 20 damage, for 2 turns.");
    expect(words("cleanse", { reach: "ally" }, [b])).toBe("A uses Light on B. No longer burning.");
    expect(words("haven")).toContain("A opens Light. Everybody on their side gets 12 HP back at the start of each of the next 3 rounds.");
    expect(words("guard", {}, [b])).toContain("A watches over B.");
    expect(words("revive", {}, [c])).toBe("A brings C back with Light. +57 HP.");
    expect(supportHeadline("A", "Light", cast(person("A"), move("absorb", { reach: "self" })).log)).toBe("A uses Light");
    expect(mendedLines(cast(person("A"), move("absorb", { reach: "self" })).log.on[0])).toEqual([`Up to ${Math.floor(FORCE * 1.25 * 0.9)} HP back from the next hit, within 2 turns`]);
    expect(statusName(status("shielded", { hp: 12 }))).toBe("Shield 12");
  });
  it("never lets a number in the rules drift from its words", () => {
    expect([RULES.blessedHeal, RULES.necroticHeal, RULES.sacrificeShare, RULES.breaksFocus, RULES.focusedHeal]).toEqual([1.25, 0.5, 0.25, 1 / 8, 4 / 3]);
  });
});
