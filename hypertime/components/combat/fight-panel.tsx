"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import type { OpenEncounter } from "@/lib/combat";
import { defendRestores, whyNotAlone } from "@/lib/combat-engine";
import { foresee, gives } from "@/lib/mending";
import { DAMAGE, extraOf, immunityLine, resistanceLine, weaknessLine } from "@/lib/powers";
import { isMod } from "@/lib/roles";
import { abilityPower, energyCost, isSupport, resolveAttack, type AttackLog } from "@/lib/stats";
import { kindOf, twistOf } from "@/lib/support";
import { isUnderdog, whyNoPlan } from "@/lib/scale/deeds";
import { PREPARE, type Effort } from "@/lib/scale/rules";
import { cn } from "@/lib/utils";
import { sizeOf } from "@/lib/scale/gap";
import { mismatch, toolsAgainst } from "@/lib/scale/match";
import { EdgePanel, useEdge } from "../scale/edge";
import { ShiftTool, SizeChips } from "../scale/shift-tool";
import { SizeNote } from "../scale/size-note";
import { Card, Vitals } from "../cards/card";
import { useCard } from "../cards/cards-context";
import { BigCard } from "../cards/post-card";
import { FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { Button } from "../ui/button";
import { justText, useDraft } from "../use-draft";
import { useViewer } from "../viewer-context";

type Fighter = OpenEncounter["fighters"][number];
export type FightItem = { id: string; name: string; value: number; quantity: number };

/** One side of the fight: their own card, with how they are doing on it. */
function Corner({ fighter, turn }: { fighter: Fighter; turn: boolean }) {
  const { view } = useCard(fighter.characterId);
  if (!view) return null;
  const live = { hp: fighter.hp, maxHp: fighter.maxHp, energy: fighter.energy, maxEnergy: fighter.maxEnergy, defending: fighter.defending, statuses: fighter.statuses };
  return (
    <div className={cn("min-w-0 flex-1 rounded-md", turn && "outline-3 outline-offset-3 outline-gold")}>
      <Card view={view} variant="fight" live={live} className="h-full [&>.hc]:h-full" linkPortrait={(portrait) => <BigCard view={view} live={live}>{portrait}</BigCard>}>
        <Vitals live={live} detailed />
        {fighter.scale !== undefined && (
          <p className="mt-2 flex flex-wrap gap-1">
            <SizeChips of={fighter} />
          </p>
        )}
        <Traits fighter={fighter} />
      </Card>
    </div>
  );
}

/** What works on them and what does not, folded away until somebody wants it. */
function Traits({ fighter }: { fighter: Fighter }) {
  const lines = [...fighter.weaknesses.map(weaknessLine), ...fighter.resistances.map(resistanceLine), ...(fighter.immunity ? [immunityLine(fighter.immunity)] : [])];
  if (lines.length === 0) return null;
  return (
    <details className="mt-2 text-sm">
      <summary className="hc-quiet cursor-pointer font-semibold hover:underline">Weaknesses</summary>
      <ul className="mt-1.5 space-y-1 [overflow-wrap:anywhere]">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}

export function FightPanel({ encounter, items, locked }: { encounter: OpenEncounter; items: FightItem[]; locked: boolean }) {
  const viewer = useViewer();
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [left, right] = encounter.fighters;
  const mine = encounter.fighters.filter((f) => f.playerId === viewer?.id);
  // Against an NPC of their own, or one of the forum's, somebody plays both sides. They are whoever moves next.
  const both = mine.length > 1;
  const me = mine.find((f) => f.characterId === encounter.turnCharacterId) ?? mine[0] ?? null;
  const them = me ? encounter.fighters.find((f) => f !== me)! : null;
  const active = encounter.status === "ACTIVE";
  const current = encounter.fighters.find((f) => f.characterId === encounter.turnCharacterId);
  const myTurn = active && current === me && me !== null;

  const respond = (accept: boolean) =>
    run(async () => {
      const result = await api<{ first: string | null }>("/api/combat/respond", { json: { encounterId: encounter.id, accept } });
      if (result.first) toast(`The fight is on. ${result.first} goes first.`);
      router.refresh();
    });
  const end = () => run(async () => {
    await api("/api/combat/end", { json: { encounterId: encounter.id } });
    router.refresh();
  });

  return (
    <section id="fight" aria-label="Fight" className="overflow-hidden rounded-md bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b px-5 py-3">
        <h2 className="text-2xl">{active ? `Round ${encounter.round}` : "Challenge"}</h2>
        <p className="font-semibold">
          {!active
            ? me?.challenger
              ? `Waiting for ${them!.name} to answer`
              : me
                ? `${them!.name} wants to fight you`
                : `${left.name} has challenged ${right.name}`
            : myTurn && !both
              ? "Your turn"
              : `${current?.name ?? "Someone"}'s turn`}
        </p>
      </div>
      <div className="flex flex-col gap-5 p-4 sm:flex-row sm:gap-6 sm:p-5">
        <Corner fighter={left} turn={active && current === left} />
        <Corner fighter={right} turn={active && current === right} />
      </div>

      {!active && me && (
        <div className="space-y-3 border-t p-5">
          <SizeNote match={left.scale === undefined || right.scale === undefined ? null : mismatch([{ name: left.name, scale: sizeOf(left) }], [{ name: right.name, scale: sizeOf(right) }])} tools={[...toolsAgainst(left, right), ...toolsAgainst(right, left)]} />
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            {me.challenger ? (
              <Button variant="outline" disabled={pending} onClick={() => respond(false)}>
                Withdraw the challenge
              </Button>
            ) : (
              <>
                <Button variant="destructive" disabled={pending} onClick={() => respond(true)}>
                  Accept the fight
                </Button>
                <Button variant="outline" disabled={pending} onClick={() => respond(false)}>
                  Decline
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      {active && me && them && !locked && <TurnForm key={`${encounter.id}:${encounter.round}:${encounter.turnCharacterId}`} encounter={encounter} me={me} them={them} items={items} myTurn={myTurn} both={both} />}
      {isMod(viewer) && (!me || viewer?.role === "ADMIN") && (
        <div className="flex flex-wrap items-center gap-4 border-t px-5 py-3">
          {!me && (
            <Button variant="outline" size="sm" disabled={pending} onClick={end}>
              {active ? "End the fight with no winner" : "Cancel the challenge"}
            </Button>
          )}
          {active && <ShiftTool encounterId={encounter.id} fighters={encounter.fighters} />}
          {error && <p className="text-destructive">{error}</p>}
        </div>
      )}
    </section>
  );
}

type Move = { key: string; label: string; detail: string; result: string; disabled: string | null; action: { type: string; abilityId?: string; itemId?: string } };

/** What makes this hit do more or less, for the line under a move. */
const twists = (log: AttackLog) => log.changes!.map((c) => c.label).join(", ");
const said = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

/** Every move with the exact number it will do. There are no dice, so the preview is the result. */
function listMoves(me: Fighter, them: Fighter, items: FightItem[], how: Effort): Move[] {
  const strike = resolveAttack(me, them, undefined, undefined, undefined, how);
  const noPlan = whyNoPlan(me, [them]);
  return [
    { key: "strike", label: "Strike", detail: said(strike.log.attributeLabel, "free", twists(strike.log)), result: `${strike.damage} damage`, disabled: null, action: { type: "strike" } },
    ...me.abilities
      .filter((a) => a.type === "ACTIVE")
      .map((a): Move => {
        const { damage, log } = resolveAttack(me, them, a, undefined, undefined, how);
        return {
          key: a.id,
          label: a.name,
          detail: said(a.damageType && DAMAGE[a.damageType].label, `${energyCost(a, me.weaknesses)} energy`, `power ${abilityPower(a)}`, extraOf(a.extra)?.label, twists(log)),
          result: `${damage} damage`,
          disabled: whyNotAlone(me, a),
          action: { type: "ability", abilityId: a.id },
        };
      }),
    ...me.abilities.filter(isSupport).map((a): Move => {
      const log = foresee(me, a, [me]);
      return {
        key: a.id,
        label: a.name,
        detail: said(kindOf(a.support.kind).label, `${energyCost(a, me.weaknesses)} energy`, twistOf(a.support.twist)?.label, log.stopped && `shut down by ${log.stopped}`),
        result: log.stopped ? "Nothing" : gives(log, me.characterId).replace(" a round each", " a turn"),
        disabled: whyNotAlone(me, a),
        action: { type: "ability", abilityId: a.id },
      };
    }),
    { key: "defend", label: "Defend", detail: "Doubles your guard until your next turn", result: `+${defendRestores(me)} energy`, disabled: null, action: { type: "defend" } },
    ...(isUnderdog(me, [them]) ? [{ key: "prepare", label: "Prepare", detail: PREPARE, result: "Guard up", disabled: noPlan, action: { type: "prepare" } }] : []),
    ...items.map((i): Move => ({
      key: i.id,
      label: i.name,
      detail: `${i.quantity} left`,
      result: `+${Math.min(i.value, me.maxHp - me.hp)} HP`,
      disabled: me.hp >= me.maxHp ? "Already at full HP" : me.statuses.some((s) => s.key === "cursed") ? "Cursed, so nothing heals you" : null,
      action: { type: "item", itemId: i.id },
    })),
  ];
}

function TurnForm({ encounter, me, them, items, myTurn, both }: { encounter: OpenEncounter; me: Fighter; them: Fighter; items: FightItem[]; myTurn: boolean; both: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const edge = useEdge(me, [them]);
  const moves = listMoves(me, them, items, edge.at(them));
  const [choice, setChoice] = useState("strike");
  const [yielding, setYielding] = useState(false);
  const [kind] = useState(justText);
  const draft = useDraft(`fight:${encounter.id}`, kind);
  const { keeper } = draft;
  const { text } = draft.data;
  const chosen = moves.find((m) => m.key === choice && !m.disabled) ?? moves[0];

  const attack = chosen.action.type === "strike" || me.abilities.some((a) => a.id === chosen.action.abilityId && !isSupport(a));
  const how = edge.send({ attack, target: attack ? them : null });
  const act = (action: Move["action"]) =>
    run(async () => {
      const { coins } = await keeper.send(() => api<{ coins: number }>("/api/combat/resolve", { json: { encounterId: encounter.id, attackerId: me.characterId, defenderId: them.characterId, action, how: action.type === "yield" ? undefined : how, narration: text } }));
      if (coins > 0) toast.success("Turn played", { description: `Your writing earned ${coins} coins.` });
      router.refresh();
    });

  return (
    <div className="space-y-5 border-t p-5">
      {myTurn ? (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            void act(chosen.action);
          }}
        >
          <fieldset>
            <legend className="mb-2 font-bold">{both ? `What does ${me.name} do?` : "Your move"}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {moves.map((m) => (
                <label
                  key={m.key}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-md border border-input px-4 py-3 transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60",
                    m.disabled && "cursor-not-allowed opacity-60 hover:bg-transparent",
                  )}
                >
                  <input type="radio" name="move" className="sr-only" checked={chosen.key === m.key} disabled={Boolean(m.disabled)} onChange={() => setChoice(m.key)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg leading-tight font-bold [font-stretch:84%]">{m.label}</span>
                    <span className="block text-sm text-muted-foreground">{m.disabled ?? m.detail}</span>
                  </span>
                  <span className="num max-w-[45%] text-right font-extrabold">{m.disabled ? "" : m.result}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <EdgePanel me={me} foes={[them]} edge={edge} attack={attack} target={attack ? them : null} words={text} />
          {both && <p className="-mt-2 text-muted-foreground">You play both sides, so {them.name} is next.</p>}
          <WritingBox earns label="Write the moment (optional)" value={text} onChange={(text) => keeper.set({ text })} draft={draft} as={me.characterId} rows={5} placeholder={`What does ${me.name} do, and what does it cost them?`} />
          <FormError>{error}</FormError>
          <Button type="submit" variant="destructive" size="lg" disabled={pending}>
            {pending ? "Playing the turn" : `${chosen.label}: ${chosen.result}`}
          </Button>
        </form>
      ) : (
        <>
          <p className="text-muted-foreground">You will be told when {them.name} has moved.</p>
          <FormError>{error}</FormError>
        </>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t pt-4">
        {yielding ? (
          <>
            <p className="font-semibold">{both ? `Does ${me.name} yield? ${them.name} wins the fight.` : `Yield? ${them.name} wins the fight.`}</p>
            <Button variant="destructive" size="sm" disabled={pending} onClick={() => act({ type: "yield" })}>
              Yield the fight
            </Button>
            <Button variant="outline" size="sm" onClick={() => setYielding(false)}>
              Keep fighting
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setYielding(true)}>
            {both ? `${me.name} yields` : "Yield"}
          </Button>
        )}
      </div>
    </div>
  );
}
