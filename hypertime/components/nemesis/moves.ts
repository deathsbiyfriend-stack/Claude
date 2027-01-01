import { defendRestores } from "@/lib/combat-engine";
import { ATTRIBUTES } from "@/lib/attributes";
import { nothingHeals } from "@/lib/nemesis/arena";
import { hitOn, legendaryOf, poolOf, ready, standing, stepsFor, takes, telegraphOf, whyNotHere, type Battle, type Hero } from "@/lib/nemesis/engine";
import { BOSS, pointsFor } from "@/lib/nemesis/file";
import type { ActInput } from "@/lib/nemesis/schemas";
import { nameKey } from "@/lib/names";
import { DAMAGE, extraOf } from "@/lib/powers";
import { abilityPower, energyCost, isSupport, type AbilitySpec, type AttackLog } from "@/lib/stats";
import { isUnderdog, whyNoPlan } from "@/lib/scale/deeds";
import { PREPARE } from "@/lib/scale/rules";
import type { Edge } from "../scale/edge";
import { said, supportMove, type Group, type Move, type Pack, type Target } from "../combat/move-picker";

/** Every move somebody can make in a boss fight, with the exact number it will do. The same rules run on the server. */
export type HeroInput = Extract<ActInput, { as: "hero" }>["action"];
export type BossInput = Extract<ActInput, { as: "nemesis" }>["action"];
export type AnswerInput = Extract<ActInput, { as: "legendary" }>["action"];
const rest = (f: Parameters<typeof defendRestores>[0]) => (defendRestores(f) > 0 ? `+${defendRestores(f)} energy` : null);
const twists = (log: AttackLog) => log.changes!.map((c) => c.label).join(", ");
const about = (a: AbilitySpec, price: string, log?: AttackLog) => said(a.damageType && DAMAGE[a.damageType].label, price, `power ${abilityPower(a)}`, extraOf(a.extra)?.label, log && twists(log));
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function heroMoves(b: Battle, hero: Hero, packs: Pack[], at: Edge["at"]): Group<HeroInput>[] {
  const how = at(ready(b.boss, hero));
  const strike = hitOn(b, hero, b.boss, null, false, how);
  const others = b.heroes.filter((h) => h !== hero);
  const up = others.filter((h) => h.state === "IN");
  const down = others.filter((h) => h.state === "DOWN");
  const riddle = b.file.ways.find((w) => w.how === "riddle");
  const heals = nothingHeals(b.arena) ? `Nothing heals in ${b.arena!.name}` : null;
  const work = b.file.goals.map((g, i): Move<HeroInput> => {
    const left = b.s.need[i] - b.s.done[i];
    const steps = Math.min(stepsFor(hero, g.attribute), left);
    return { key: `work-${i}`, label: g.name, detail: said(`${ATTRIBUTES[g.attribute].label} makes it faster`, `${many(left, "step")} to go`), result: many(steps, "step"), disabled: left <= 0 ? "Done" : null, act: () => ({ type: "work", goal: i }) };
  });
  const some = (yes: unknown, make: () => Move<HeroInput>): Move<HeroInput>[] => (yes ? [make()] : []);
  const groups: Group<HeroInput>[] = [
    {
      title: "Attack",
      moves: [
        { key: "strike", label: "Strike", detail: said(strike.log.attributeLabel, "free", twists(strike.log)), result: `${strike.damage} damage`, disabled: null, act: () => ({ type: "strike" }) },
        ...hero.abilities
          .filter((a) => a.type === "ACTIVE")
          .map((a): Move<HeroInput> => {
            const { damage, log } = hitOn(b, hero, b.boss, a, false, how);
            return { key: a.id, label: a.name, detail: about(a, `${energyCost(a, hero.weaknesses)} energy`, log), result: `${damage} damage`, disabled: whyNotHere(b, hero, a), act: () => ({ type: "ability", abilityId: a.id }) };
          }),
      ],
    },
    { title: "Help your side", moves: hero.abilities.filter(isSupport).map((a) => supportMove<HeroInput>(hero, a, b.heroes, whyNotHere(b, hero, a), (on) => ({ type: "ability", abilityId: a.id, on }))) },
    {
      title: "Stop them another way",
      moves: [
        ...work,
        ...some(riddle, () => ({ key: "answer", label: "Answer the riddle", detail: "One answer takes your move", result: "Ends it, if you are right", disabled: b.s.round < BOSS.answersFrom ? `From round ${BOSS.answersFrom} on` : null, words: true, act: (_, words) => ({ type: "answer", text: words }) })),
      ],
    },
    {
      title: "Together",
      moves: [
        ...some(others.length > 0, () => ({
          key: "cover",
          label: "Cover somebody",
          detail: "Their hits land on you instead, on a doubled guard",
          result: null,
          disabled: up.length === 0 ? "Nobody else is standing" : null,
          on: up.map((h) => ({ id: h.characterId, result: `${h.hp} HP`, disabled: h.covering === hero.characterId ? "Covering you" : b.heroes.some((x) => x !== hero && x.covering === h.characterId) ? "Covered already" : null })),
          act: ([on]) => ({ type: "cover", on }),
        })),
        ...some(down.length > 0, () => ({
          key: "help",
          label: "Help somebody up",
          detail: `They come back with ${BOSS.helpUp * 100}% of their HP, once each`,
          result: null,
          disabled: down.every((h) => h.helped) ? "Everybody who is down was helped up once" : null,
          on: down.map((h) => ({ id: h.characterId, result: `${Math.ceil(h.maxHp * BOSS.helpUp)} HP`, disabled: h.helped ? "Helped up once" : null })),
          act: ([on]) => ({ type: "help", on }),
        })),
      ],
    },
    {
      title: "Hold on",
      moves: [
        { key: "defend", label: "Defend", detail: "Doubles your guard until your next turn", result: rest(hero), disabled: null, act: () => ({ type: "defend" }) },
        ...(isUnderdog(hero, [b.boss]) ? [{ key: "prepare", label: "Prepare", detail: PREPARE, result: null, disabled: whyNoPlan(hero, [b.boss]), act: () => ({ type: "prepare" as const }) }] : []),
        ...packs.map((p): Move<HeroInput> => {
          const on = [hero, ...up];
          return { key: p.id, label: p.name, detail: `${p.quantity} left`, result: null, disabled: heals ?? (on.every((h) => h.hp >= h.maxHp) ? "Everybody is at full HP" : null), on: on.map((h) => ({ id: h.characterId, result: `+${Math.min(p.heal, h.maxHp - h.hp)} HP`, disabled: h.hp >= h.maxHp ? "At full HP" : null })), act: ([on]) => ({ type: "item", itemId: p.id, on }) };
        }),
      ],
    },
  ];
  return groups.filter((g) => g.moves.length > 0);
}

/** Everybody it can hit, with what each of them would take. Whoever is covered passes it on. */
function targets(b: Battle, ability: AbilitySpec | null, at: Edge["at"]): Target[] {
  return standing(b).map((h) => {
    const { to, less } = takes(b, h.characterId, ability);
    const hit = hitOn(b, b.boss, to, ability, false, at(to)).damage;
    const damage = hit > 0 ? Math.max(1, hit - less) : 0;
    return { id: h.characterId, result: to === h ? `${damage} damage` : `${damage} damage to ${to.name}`, disabled: null, friend: false };
  });
}

export function bossMoves(b: Battle, at: Edge["at"]): Group<BossInput>[] {
  const { boss, s } = b;
  const big = telegraphOf(b);
  const wide = big && standing(b).map((h) => hitOn(b, boss, h, big, true, at(h)).damage);
  return [
    ...(big && wide
      ? [
          {
            title: "The one they see coming",
            moves: [
              s.telegraph
                ? { key: "release", label: `Let ${big.name} go`, detail: about(big, `${energyCost(big, boss.weaknesses)} energy`), result: wide.length > 1 ? `${Math.min(...wide)} to ${Math.max(...wide)} each` : `${wide[0] ?? 0}`, disabled: whyNotHere(b, boss, big), act: () => ({ type: "release" as const }) }
                : { key: "telegraph", label: `Announce ${big.name}`, detail: "Free now, and it hits everybody on your next turn, unless they break it", result: null, disabled: whyNotHere(b, { ...boss, energy: boss.maxEnergy }, big), act: () => ({ type: "telegraph" as const }) },
            ] as Move<BossInput>[],
          },
        ]
      : []),
    {
      title: s.telegraph ? `Do something else, and let ${s.telegraph.ability} go to waste` : "Attack",
      moves: [
        { key: "strike", label: "Strike", detail: "Free", result: null, disabled: null, on: targets(b, null, at), act: ([on]: string[]) => ({ type: "strike" as const, on }) },
        ...poolOf(b).map((a) => ({ key: a.id, label: a.name, detail: about(a, `${energyCost(a, boss.weaknesses)} energy`), result: null, disabled: whyNotHere(b, boss, a), on: targets(b, a, at), act: ([on]: string[]) => ({ type: "ability" as const, abilityId: a.id, on }) })),
      ],
    },
    { title: "Hold on", moves: [{ key: "defend", label: "Defend", detail: "Doubles your guard until your next turn", result: rest(boss), disabled: null, act: () => ({ type: "defend" as const }) }] },
  ];
}

/** What can come between the heroes' moves. It costs points instead of energy. */
export function answerMoves(b: Battle, at: Edge["at"]): Move<AnswerInput>[] {
  const { boss, s } = b;
  const one = (a: AbilitySpec | null): Move<AnswerInput> => {
    const points = pointsFor(a);
    const no = s.used.includes(a ? nameKey(a.name) : "strike") ? "Used this round" : points > s.points ? "Not enough points" : a && whyNotHere(b, boss, a, true);
    return { key: a?.id ?? "strike", label: a?.name ?? "Strike", detail: said(a?.damageType && DAMAGE[a.damageType].label, many(points, "point"), extraOf(a?.extra ?? null)?.label), result: null, disabled: no, on: targets(b, a, at), act: ([on]) => (a ? { type: "ability", abilityId: a.id, on } : { type: "strike", on }) };
  };
  return [...legendaryOf(b).map(one), one(null)];
}
