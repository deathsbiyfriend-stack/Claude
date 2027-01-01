import { defendRestores } from "@/lib/combat-engine";
import { DAMAGE, extraOf, has } from "@/lib/powers";
import { isSupport, abilityPower, energyCost, type AbilitySpec, type AttackLog } from "@/lib/stats";
import { across, foesOf, hitOn, inReach, sideOf, standing, sweeps, takes, whyNotHere, type Corner, type Skirmish } from "@/lib/skirmish/engine";
import type { ActInput } from "@/lib/skirmish/schemas";
import { isUnderdog, whyNoPlan } from "@/lib/scale/deeds";
import { PREPARE } from "@/lib/scale/rules";
import type { Edge } from "../scale/edge";
import { said, supportMove, type Group, type Move, type Pack, type Target } from "../combat/move-picker";

/** Every move somebody can make in a skirmish, with the exact number it will do. The same rules run on the server. */
export type SkirmishInput = ActInput["action"];

const twists = (log: AttackLog) => log.changes!.map((c) => c.label).join(", ");

/** Everybody it can be aimed at, with what each of them would take. Whoever is covered passes it on. */
function targets(b: Skirmish, me: Corner, ability: AbilitySpec | null, at: Edge["at"]): Target[] {
  return inReach(b, me).map((f) => {
    const how = at(f);
    const { to, less } = takes(b, me, f.characterId, ability, how);
    const { damage, log } = hitOn(me, to, ability, false, how);
    return { id: f.characterId, result: `${damage > 0 ? Math.max(1, damage - less) : 0} damage${to === f ? "" : ` to ${to.name}`}`, disabled: null, friend: f.side === me.side, note: said(`${f.hp} HP left`, twists(log)) };
  });
}

export function skirmishMoves(b: Skirmish, me: Corner, packs: Pack[], at: Edge["at"]): Group<SkirmishInput>[] {
  const side = sideOf(b, me.side);
  const near = standing(b, me.side).filter((f) => f !== me);
  const attack = (a: AbilitySpec): Move<SkirmishInput> => {
    const common = { key: a.id, label: a.name, disabled: whyNotHere(b, me, a), detail: said(a.damageType && DAMAGE[a.damageType].label, `${energyCost(a, me.weaknesses)} energy`, `power ${abilityPower(a)}`, extraOf(a.extra)?.label) };
    if (!sweeps(b, me, a)) return { ...common, result: null, on: targets(b, me, a, at), act: (on) => ({ type: "ability", abilityId: a.id, on }) };
    const hits = standing(b, across(me.side)).map((f): Target => ({ id: f.characterId, result: `${hitOn(me, f, a, true, at(f)).damage} damage`, disabled: null, note: `${f.hp} HP left` }));
    const each = hits.map((t) => parseInt(t.result));
    const [low, high] = [Math.min(...each), Math.max(...each)];
    return { ...common, result: low === high ? `${low} damage each` : `${low} to ${high} damage each`, reaches: hits, act: () => ({ type: "ability", abilityId: a.id }) };
  };
  const held = has(me.statuses, "restrained") ? "Cannot step in while restrained" : null;
  const groups: Group<SkirmishInput>[] = [
    { title: "Attack", moves: [{ key: "strike", label: "Strike", detail: "Free", result: null, disabled: null, on: targets(b, me, null, at), act: ([on]) => ({ type: "strike", on }) }, ...me.abilities.filter((a) => a.type === "ACTIVE").map(attack)] },
    {
      title: "Help your side",
      moves: [
        ...me.abilities.filter(isSupport).map((a) => supportMove<SkirmishInput>(me, a, side, whyNotHere(b, me, a), (on) => ({ type: "ability", abilityId: a.id, on }))),
        ...(side.length > 1
          ? [
              {
                key: "cover",
                label: "Cover somebody",
                detail: "Until your next move, their hits land on you, on a doubled guard",
                result: null,
                disabled: held ?? (near.length === 0 ? "Nobody else is standing" : null),
                on: near.map((f) => ({ id: f.characterId, result: `${f.hp} HP`, disabled: f.covering === me.characterId ? "Covering you" : b.fighters.some((x) => x !== me && x.covering === f.characterId) ? "Covered already" : null })),
                act: ([on]: string[]) => ({ type: "cover" as const, on }),
              },
            ]
          : []),
      ],
    },
    {
      title: "Hold on",
      moves: [
        { key: "defend", label: "Defend", detail: "Doubles your guard until your next move", result: defendRestores(me) > 0 ? `+${defendRestores(me)} energy` : null, disabled: null, act: () => ({ type: "defend" }) },
        ...(isUnderdog(me, foesOf(b, me)) ? [{ key: "prepare", label: "Prepare", detail: PREPARE, result: null, disabled: whyNoPlan(me, foesOf(b, me)), act: () => ({ type: "prepare" as const }) }] : []),
        ...packs.map((p): Move<SkirmishInput> => {
          const on = [me, ...near].map((f) => ({ f, no: f.hp >= f.maxHp ? "At full HP" : has(f.statuses, "cursed") ? "Cursed" : null }));
          return { key: p.id, label: p.name, detail: `${p.quantity} left`, result: null, disabled: on.every((x) => x.no) ? "Nobody can use it now" : null, on: on.map(({ f, no }) => ({ id: f.characterId, result: `+${Math.min(p.heal, f.maxHp - f.hp)} HP`, disabled: no })), act: ([on]) => ({ type: "item", itemId: p.id, on }) };
        }),
      ],
    },
  ];
  return groups.filter((g) => g.moves.length > 0);
}
