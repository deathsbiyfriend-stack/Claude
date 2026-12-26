"use client";
import { motion } from "framer-motion";
import { Shield } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import type { OpenEncounter } from "@/lib/combat";
import { defendRestores, whyNot } from "@/lib/combat-engine";
import { DAMAGE, extraOf, immunityLine, resistanceLine, STATUS, weaknessLine } from "@/lib/powers";
import { isMod } from "@/lib/roles";
import { abilityPower, energyCost, resolveAttack, type AttackLog } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "../animated-number";
import { Portrait } from "../avatar";
import { FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { Button } from "../ui/button";
import { useDraft } from "../use-draft";
import { useViewer } from "../viewer-context";

type Fighter = OpenEncounter["fighters"][number];
export type FightItem = { id: string; name: string; value: number; quantity: number };

function Meter({ label, value, max, className }: { label: string; value: number; max: number; className: string }) {
  return (
    <div>
      <p className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="num">
          <AnimatedNumber value={value} className="font-bold" /> / {max}
        </span>
      </p>
      <div className="mt-0.5 h-3 overflow-hidden bg-foreground/15" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <motion.div className={cn("h-full", className)} initial={false} animate={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} transition={{ type: "spring", stiffness: 140, damping: 22 }} />
      </div>
    </div>
  );
}

function Corner({ fighter, turn, flip }: { fighter: Fighter; turn: boolean; flip?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-1 gap-3 sm:gap-4", flip && "sm:flex-row-reverse")}>
      <Portrait src={fighter.portraitUrl} name={fighter.name} className={cn("w-16 self-start sm:w-24", turn && "outline-3 outline-offset-2 outline-gold")} sizes="96px" />
      <div className="min-w-0 flex-1 space-y-2">
        <p className={cn("flex flex-wrap items-center gap-x-2 leading-tight", flip && "sm:justify-end")}>
          <span className="truncate text-2xl font-extrabold [font-stretch:78%]">{fighter.name}</span>
          {fighter.defending && (
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-link">
              <Shield className="size-4" aria-hidden /> Guarding
            </span>
          )}
        </p>
        <Meter label="HP" value={fighter.hp} max={fighter.maxHp} className="bg-crimson" />
        <Meter label="Energy" value={fighter.energy} max={fighter.maxEnergy} className="bg-[#1fb25a]" />
        {fighter.statuses.length > 0 && (
          <ul className={cn("space-y-1", flip && "sm:text-right")}>
            {fighter.statuses.map((s) => (
              <li key={s.key} className="text-sm leading-snug">
                <strong className="text-crimson-ink">
                  {STATUS[s.key].label}
                  {(s.stacks ?? 1) > 1 && ` × ${s.stacks}`}
                </strong>{" "}
                <span className="text-muted-foreground">{s.tick ? `${s.tick} damage a turn, ${s.turns} more ${s.turns === 1 ? "turn" : "turns"}` : `${s.turns} more ${s.turns === 1 ? "turn" : "turns"}`}</span>
              </li>
            ))}
          </ul>
        )}
        <Traits fighter={fighter} flip={flip} />
      </div>
    </div>
  );
}

/** What works on them and what does not, folded away until somebody wants it. */
function Traits({ fighter, flip }: { fighter: Fighter; flip?: boolean }) {
  const lines = [...fighter.weaknesses.map(weaknessLine), ...fighter.resistances.map(resistanceLine), ...(fighter.immunity ? [immunityLine(fighter.immunity)] : [])];
  if (lines.length === 0) return null;
  return (
    <details className={cn("text-sm", flip && "sm:text-right")}>
      <summary className="cursor-pointer font-semibold text-muted-foreground hover:text-foreground">Weaknesses</summary>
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
  const me = encounter.fighters.find((f) => f.ownerId === viewer?.id) ?? null;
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
            : myTurn
              ? "Your turn"
              : `${current?.name ?? "Someone"}'s turn`}
        </p>
      </div>
      <div className="flex flex-col gap-6 p-5 sm:flex-row sm:gap-10">
        <Corner fighter={left} turn={active && current === left} />
        <Corner fighter={right} turn={active && current === right} flip />
      </div>

      {!active && me && (
        <div className="space-y-3 border-t p-5">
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
      {active && me && them && !locked && <TurnForm key={`${encounter.id}:${encounter.round}:${encounter.turnCharacterId}`} encounter={encounter} me={me} them={them} items={items} myTurn={myTurn} />}
      {isMod(viewer) && !me && (
        <div className="flex flex-wrap items-center gap-4 border-t px-5 py-3">
          <Button variant="outline" size="sm" disabled={pending} onClick={end}>
            {active ? "End the fight with no winner" : "Cancel the challenge"}
          </Button>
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
function listMoves(me: Fighter, them: Fighter, items: FightItem[]): Move[] {
  const strike = resolveAttack(me, them);
  return [
    { key: "strike", label: "Strike", detail: said(strike.log.attributeLabel, "free", twists(strike.log)), result: `${strike.damage} damage`, disabled: null, action: { type: "strike" } },
    ...me.abilities
      .filter((a) => a.type === "ACTIVE")
      .map((a): Move => {
        const { damage, log } = resolveAttack(me, them, a);
        return {
          key: a.id,
          label: a.name,
          detail: said(a.damageType && DAMAGE[a.damageType].label, `${energyCost(a, me.weaknesses)} energy`, `power ${abilityPower(a)}`, extraOf(a.extra)?.label, twists(log)),
          result: `${damage} damage`,
          disabled: whyNot(me, a),
          action: { type: "ability", abilityId: a.id },
        };
      }),
    { key: "defend", label: "Defend", detail: "Doubles your guard until your next turn", result: `+${defendRestores(me)} energy`, disabled: null, action: { type: "defend" } },
    ...items.map((i): Move => ({
      key: i.id,
      label: i.name,
      detail: `${i.quantity} left`,
      result: `+${Math.min(i.value, me.maxHp - me.hp)} HP`,
      disabled: me.hp >= me.maxHp ? "Already at full HP" : null,
      action: { type: "item", itemId: i.id },
    })),
  ];
}

function TurnForm({ encounter, me, them, items, myTurn }: { encounter: OpenEncounter; me: Fighter; them: Fighter; items: FightItem[]; myTurn: boolean }) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const moves = listMoves(me, them, items);
  const [choice, setChoice] = useState("strike");
  const [yielding, setYielding] = useState(false);
  const [text, setText, clear] = useDraft(`fight:${encounter.id}`);
  const chosen = moves.find((m) => m.key === choice && !m.disabled) ?? moves[0];

  const act = (action: Move["action"]) =>
    run(async () => {
      const { status } = await api<{ status: string }>("/api/combat/resolve", { json: { encounterId: encounter.id, attackerId: me.characterId, defenderId: them.characterId, action, narration: text } });
      clear();
      if (status === "PENDING") toast.success("Turn played", { description: "The result is live. Your writing shows once a moderator approves it." });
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
            <legend className="mb-2 font-bold">Your move</legend>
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
                  <span className="num font-extrabold whitespace-nowrap">{m.result}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <WritingBox label="Write the moment (optional)" value={text} onChange={setText} rows={5} placeholder={`What does ${me.name} do, and what does it cost them?`} />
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
            <p className="font-semibold">Yield? {them.name} wins the fight.</p>
            <Button variant="destructive" size="sm" disabled={pending} onClick={() => act({ type: "yield" })}>
              Yield the fight
            </Button>
            <Button variant="outline" size="sm" onClick={() => setYielding(false)}>
              Keep fighting
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => setYielding(true)}>
            Yield
          </Button>
        )}
      </div>
    </div>
  );
}
