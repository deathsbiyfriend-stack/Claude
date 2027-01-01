import { ATTRIBUTE_KEYS, type StatBlock } from "../attributes";
import { defendRestores, type Fighter } from "../combat-engine";
import { getRank, maxEnergy, maxHp, type AbilitySpec, type Rank } from "../stats";
import type { Arena } from "./arena";
import type { ThreatFile } from "./file";
import { bossAnswer, bossMove, heroMove, hitOn, legendaryOf, poolOf, standing, startBattle, stepsFor, telegraphOf, whyNoAnswer, whyNotHere, yetToMove, type Battle, type BossAction, type Hero, type HeroAction } from "./engine";
import { whyNotHow } from "../scale/deeds";
import type { Effort } from "../scale/rules";
import { attacksOf, pointsFor } from "./file";
import { nameKey } from "../names";
import type { ReadingKey } from "./words";

/**
 * Plays a whole boss fight out, with both sides making sensible moves. It is how the numbers in file.ts were chosen, and
 * it is where the reading on a threat file comes from.
 */
/** What the heroes go for. "force" only hits, "clever" splits up, "rush" does nothing but the objectives, and "wall" hides behind its guard. */
export type Plan = "force" | "clever" | "rush" | "wall";
const usable = (b: Battle, f: Fighter, pool: AbilitySpec[], free = false) => pool.filter((a) => whyNotHere(b, f, a, free) === null);

/** Somebody smaller spends their leverage one point at a time, as long as it does more than the same attack without it. */
function lean(b: Battle, h: Hero, action: HeroAction): Effort {
  if (action.type !== "strike" && action.type !== "ability") return {};
  const ability = action.type === "ability" ? h.abilities.find((a) => a.id === action.abilityId)! : null;
  const how: Effort = { leverage: "pierce" };
  return whyNotHow(h, [b.boss], how, { attack: true, target: b.boss }) === null && hitOn(b, h, b.boss, ability, false, how).damage > hitOn(b, h, b.boss, ability).damage * 1.5 ? how : {};
}
function heroChoice(b: Battle, h: Hero, plan: Plan): HeroAction {
  const fallen = b.heroes.find((x) => x.state === "DOWN" && !x.helped);
  const options = [null, ...usable(b, h, attacksOf(h.abilities))].map((a) => ({ a, hit: hitOn(b, h, b.boss, a) }));
  const best = options.sort((x, y) => y.hit.damage - x.hit.damage)[0];
  const attack: HeroAction = best.a ? { type: "ability", abilityId: best.a.id } : { type: "strike" };
  if (best.hit.damage >= b.boss.hp) return attack;
  if (b.s.telegraph) {
    const left = b.s.telegraph.needed - b.s.telegraph.taken;
    const rest = yetToMove(b).reduce((sum, x) => sum + Math.max(...[null, ...usable(b, x, attacksOf(x.abilities))].map((a) => { const hit = hitOn(b, x, b.boss, a); return hit.damage * (hit.spot ? 2 : 1); })), 0);
    if (rest < left) return { type: "defend" };
    return attack;
  }
  if (fallen) return { type: "help", on: fallen.characterId };
  if (plan === "wall") return { type: "defend" };
  if (plan === "rush" && b.s.need.some((n, i) => b.s.done[i] < n)) return { type: "work", goal: b.file.goals.map((g, i) => ({ i, steps: b.s.done[i] < b.s.need[i] ? stepsFor(h, g.attribute) : 0 })).sort((x, y) => y.steps - x.steps)[0].i };
  if (plan === "clever" && b.s.need.length > 0 && b.file.ways.some((w) => w.how === "goals")) {
    const work = b.file.goals.map((g, i) => ({ i, steps: b.s.done[i] < b.s.need[i] ? stepsFor(h, g.attribute) : 0 })).sort((x, y) => y.steps - x.steps)[0];
    const left = b.s.need.reduce((sum, n, i) => sum + n - b.s.done[i], 0);
    if (work.steps === 2 || (work.steps === 1 && left <= standing(b).length)) return { type: "work", goal: work.i };
  }
  // Catch a breath when the strike is poor and an attack is within reach of one rest.
  const strike = options.find((o) => !o.a)!;
  const wish = Math.max(0, ...attacksOf(h.abilities).filter((a) => whyNotHere(b, { ...h, energy: h.energy + defendRestores(h) }, a) === null).map((a) => hitOn(b, h, b.boss, a).damage));
  if (!best.a && wish > strike.hit.damage * 2.2) return { type: "defend" };
  return attack;
}
function target(b: Battle, a: AbilitySpec | null) {
  const hits = standing(b).map((h) => ({ h, damage: hitOn(b, b.boss, b.heroes.find((x) => x.covering === h.characterId) ?? h, a).damage }));
  const kill = hits.filter((x) => x.damage >= x.h.hp).sort((x, y) => y.h.hp - x.h.hp)[0];
  return kill ?? hits.sort((x, y) => y.damage / y.h.hp - x.damage / x.h.hp)[0];
}
function bossChoice(b: Battle): BossAction {
  if (b.s.telegraph) {
    const a = telegraphOf(b);
    return a && whyNotHere(b, b.boss, a) === null ? { type: "release" } : { type: "defend" };
  }
  const options = [null, ...usable(b, b.boss, poolOf(b))].map((a) => ({ a, t: target(b, a) })).sort((x, y) => Math.min(y.t.damage, y.t.h.hp) - Math.min(x.t.damage, x.t.h.hp));
  const best = options[0];
  const big = telegraphOf(b);
  if (big && whyNotHere(b, b.boss, big) === null && standing(b).length >= 2) {
    const all = standing(b).reduce((sum, h) => sum + Math.min(h.hp, hitOn(b, b.boss, h, big, true).damage), 0);
    if (all > 2 * Math.min(best.t.damage, best.t.h.hp)) return { type: "telegraph" };
  }
  return best.a ? { type: "ability", abilityId: best.a.id, on: best.t.h.characterId } : { type: "strike", on: best.t.h.characterId };
}

export type Reading = { winner: "HEROES" | "NEMESIS" | null; how: string; rounds: number; left: number; down: number };
export function playOut(file: ThreatFile, arena: Arena | null, boss: Fighter, heroes: Fighter[], plan: Plan = "force"): Reading {
  let { battle: b } = startBattle(file, arena, boss, heroes);
  for (let i = 0; i < 1000 && !b.s.outcome; i++) {
    if (b.s.side === "NEMESIS") b = bossMove("", b, bossChoice(b)).battle;
    else {
      const [next] = yetToMove(b);
      const action = heroChoice(b, next, plan);
      b = heroMove("", b, next.characterId, action, lean(b, next, action)).battle;
      for (let n = 0; n < 4 && !b.s.outcome && b.s.side === "HEROES" && whyNoAnswer(b) === null; n++) {
        const moves = [null, ...usable(b, b.boss, legendaryOf(b), true)].filter((a) => pointsFor(a) <= b.s.points && !b.s.used.includes(a ? nameKey(a.name) : "strike"));
        if (moves.length === 0) break;
        const best = moves.map((a) => ({ a, t: target(b, a) })).sort((x, y) => y.t.damage / pointsFor(y.a) - x.t.damage / pointsFor(x.a))[0];
        b = bossAnswer("", b, best.a ? { type: "ability", abilityId: best.a.id, on: best.t.h.characterId } : { type: "strike", on: best.t.h.characterId }).battle;
      }
    }
  }
  return { winner: b.s.outcome?.winner ?? null, how: b.s.outcome?.how ?? "stuck", rounds: b.s.round, left: b.boss.hp / b.boss.maxHp, down: b.heroes.filter((h) => h.state === "DOWN").length };
}

/** One word for how it would go, from the best the heroes managed in a few tries. It is a guess: real players talk to each other. */
export function reading(file: ThreatFile, arena: Arena | null, boss: Fighter, heroes: Fighter[]): ReadingKey {
  const tries = (["force", "clever", "rush"] as const).map((plan) => playOut(file, arena, boss, heroes, plan));
  const won = tries.filter((t) => t.winner === "HEROES");
  if (won.length > 0) {
    const down = Math.min(...won.map((t) => t.down / heroes.length));
    return down === 0 && won.length > 1 ? "easy" : down < 0.5 ? "good" : "even";
  }
  const left = Math.min(...tries.map((t) => t.left));
  return left < 0.2 ? "even" : left < 0.45 ? "long" : "hopeless";
}

/** Somebody to try a threat file on: as strong as this in all, no better at one thing than at another, with two plain attacks. */
export function sparring(total: number, ranks: Rank[], count: number, scale?: number): Fighter[] {
  const each = Math.floor(total / ATTRIBUTE_KEYS.length);
  const stats = Object.fromEntries(ATTRIBUTE_KEYS.map((k, i) => [k, each + (i < total % ATTRIBUTE_KEYS.length ? 1 : 0)])) as StatBlock;
  const rank = getRank(total, ranks);
  const abilities: AbilitySpec[] = [
    { id: "quick", name: "Quick", type: "ACTIVE", attribute: "combat", cost: 10, cooldown: 0, damageType: "kinetic", extra: null, origin: "innate", sources: [] },
    { id: "heavy", name: "Heavy", type: "ACTIVE", attribute: "energy", cost: 25, cooldown: 2, damageType: "heat", extra: null, origin: "innate", sources: [] },
  ];
  const [hp, energy] = [maxHp(stats, rank), maxEnergy(stats, abilities)];
  return Array.from({ length: count }, (_, i) => ({ characterId: `hero-${i}`, name: `Hero ${i + 1}`, stats, rank, abilities, hp, maxHp: hp, energy, maxEnergy: energy, defending: false, cooldowns: {}, statuses: [], weaknesses: [], resistances: [], immunity: null, scale }));
}
