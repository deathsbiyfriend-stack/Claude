"use client";
import { useId, useState } from "react";
import type { Fighter } from "@/lib/combat-engine";
import { isUnderdog, leverageOf, weigh, whyNotHow } from "@/lib/scale/deeds";
import { couldCrush, holdsAnyway, mayHold, sizeOf } from "@/lib/scale/gap";
import { apart, DEFY, LEVERAGE, LEVERAGE_KEYS, SCALE, spends, SPOTLIGHT, startingLeverage, PLAIN_SCALE, type Effort } from "@/lib/scale/rules";
import { cn } from "@/lib/utils";
import { writtenLength } from "@/lib/writing-coins";
import { option, shut } from "../combat/move-picker";
import { Pips, ScaleBars } from "./badge";

/** What somebody adds to a move when the two sides are not the same size. Every number is the one the server will come to. */
export type Edge = {
  how: Effort;
  set: (how: Effort) => void;
  /** What counts against this one person. A choice that does not go with them is left out. */
  at: (target: Fighter) => Effort;
  /** What to send along with a move. */
  send: (move: { attack: boolean; target?: Fighter | null }) => Effort;
};
export function useEdge(me: Fighter | null, foes: Fighter[]): Edge {
  const [how, set] = useState<Effort>({});
  const fits = (part: Effort, move: { attack: boolean; target?: Fighter | null }) => (me && whyNotHow(me, foes, part, move) === null ? part : {});
  const send: Edge["send"] = (move) => {
    if (!me) return {};
    const { hold, ...lever } = how;
    // The two of them together can cost more than there is. Then the one that was chosen first goes.
    const spend = Object.keys(fits(lever, move)).length > 0 ? lever : { ...fits({ leverage: lever.leverage }, move) };
    return { ...spend, ...(move.target && mayHold(me, move.target) && hold != null && { hold }) };
  };
  return { how, set, send, at: (target) => (me ? weigh(me, send({ attack: true, target })) : {}) };
}

type Props = { me: Fighter; foes: Fighter[]; edge: Edge; /** Whether the move they have chosen is an attack, and whom it is for. */ attack: boolean; target: Fighter | null; /** What they have written so far. */ words: string };
export function EdgePanel({ me, foes, edge, attack, target, words }: Props) {
  const under = isUnderdog(me, foes);
  const over = target !== null && attack && mayHold(me, target);
  if (!under && !over) return null;
  return (
    <div className="space-y-4 rounded-md bg-well p-4" data-testid="edge">
      {over && <Restrain me={me} target={target} edge={edge} />}
      {under && !over && <Lever me={me} foes={foes} edge={edge} attack={attack} target={target} words={words} />}
    </div>
  );
}

const Sizes = ({ me, them }: { me: Fighter; them: Fighter }) => (
  <p className="flex flex-wrap items-end gap-x-3 gap-y-1 font-bold">
    <span className="inline-flex items-end gap-2">
      <ScaleBars scale={sizeOf(me)} className="text-xl" /> {me.name}
    </span>
    <span className="text-sm font-normal text-muted-foreground">against</span>
    <span className="inline-flex items-end gap-2">
      <ScaleBars scale={sizeOf(them)} className="text-xl" /> {them.name}
    </span>
  </p>
);

/** For the smaller one: what they have to spend, and what on. */
function Lever({ me, foes, edge, attack, target, words }: Props) {
  const name = useId();
  const { how, set } = edge;
  const biggest = [...foes].sort((a, b) => sizeOf(b) - sizeOf(a))[0];
  const them = target ?? biggest;
  const left = leverageOf(me);
  const now = edge.send({ attack, target });
  const spending = spends(now, left);
  const written = writtenLength(words);
  // Nearly all of it goes with an attack, and would only be in the way of anything else.
  const keys = [null, ...LEVERAGE_KEYS.filter((key) => attack || key === "tide")];
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <Sizes me={me} them={them} />
        <p className="flex items-center gap-2.5 text-sm font-bold">
          Leverage <Pips left={left} of={startingLeverage(me.scale ?? PLAIN_SCALE)} spending={spending} />
        </p>
      </div>
      <p className="text-sm text-muted-foreground">
        {them.name} is {apart(sizeOf(them) - sizeOf(me))} bigger. Leverage is how a smaller person wins anyway, and what you start with has to last for the whole fight.
      </p>
      <fieldset>
        <legend className="mb-1.5 text-sm font-bold text-muted-foreground">Add to this move</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {keys.map((key) => {
            const no = key && whyNotHow(me, foes, { leverage: key }, { attack, target });
            return (
              <label key={key ?? "none"} className={cn(option, "items-start bg-card py-2.5", no && shut)}>
                <input type="radio" name={name} className="sr-only" checked={(now.leverage ?? null) === key} disabled={Boolean(no)} onChange={() => set({ ...how, leverage: key })} />
                <span className="min-w-0 flex-1">
                  <span className="block leading-tight font-bold [font-stretch:84%]">{key ? LEVERAGE[key].label : "Nothing extra"}</span>
                  <span className="block text-sm text-muted-foreground">{no || (key ? LEVERAGE[key].does : left === 0 ? "Everything is spent" : "Keep it for later")}</span>
                </span>
                {key && <span className="num shrink-0 font-extrabold">{key === "gambit" ? (left >= LEVERAGE.gambit.cost ? left : LEVERAGE.gambit.cost) : LEVERAGE[key].cost}</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
      {attack && (
        <label className={cn(option, "items-start bg-card py-2.5", whyNotHow(me, foes, { spotlight: true }, { attack, target }) && shut)}>
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[#ffc629]" checked={Boolean(now.spotlight)} disabled={whyNotHow(me, foes, { spotlight: true }, { attack, target }) !== null} onChange={(e) => set({ ...how, spotlight: e.target.checked })} />
          <span className="min-w-0 flex-1">
            <span className="block leading-tight font-bold [font-stretch:84%]">{SPOTLIGHT.label}</span>
            <span className="block text-sm text-muted-foreground">{SPOTLIGHT.does}</span>
            {now.spotlight && (
              <span className={cn("num mt-1 block text-sm font-bold", written >= SCALE.spotlightWords ? "text-good" : "text-crimson-ink")} role="status">
                {written >= SCALE.spotlightWords ? "Long enough" : `${written} of ${SCALE.spotlightWords} characters written below`}
              </span>
            )}
          </span>
          <span className="num shrink-0 font-extrabold">{SPOTLIGHT.cost}</span>
        </label>
      )}
      {!attack && <p className="text-sm text-muted-foreground">There is more to spend it on when you attack.</p>}
      <p className="text-sm">
        <strong>{DEFY.label}</strong>{" "}
        <span className="text-muted-foreground">{left - spending >= DEFY.cost ? "is ready. If a hit would end it for you, three points go, and you are left with 1 HP." : `needs ${DEFY.cost} points in hand, and ${spending > 0 ? "after this move you would have" : "you have"} ${left - spending}.`}</span>
      </p>
    </>
  );
}

/** For the bigger one: whether to be careful. */
function Restrain({ me, target, edge }: { me: Fighter; target: Fighter; edge: Edge }) {
  const name = useId();
  const crush = couldCrush(me, target);
  const anyway = holdsAnyway(me, target);
  const hold = edge.how.hold ?? anyway;
  const choices = [
    { hold: true, label: "Hold back", does: `Never more than a quarter of what ${target.name} can take.` },
    crush ? { hold: false, label: "Go all out", does: `Never less than a quarter of what ${target.name} can take, and half of that on a raised guard.` } : { hold: false, label: "Fight as usual", does: "A little harder than somebody their own size." },
  ];
  return (
    <>
      <Sizes me={me} them={target} />
      <fieldset>
        <legend className="mb-1.5 text-sm text-muted-foreground">
          {target.name} is {apart(sizeOf(target) - sizeOf(me))} smaller.{anyway && ` ${me.name} never kills, so they hold back by themselves.`}
        </legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {choices.map((c) => (
            <label key={c.label} className={cn(option, "items-start bg-card py-2.5")}>
              <input type="radio" name={name} className="sr-only" checked={hold === c.hold} onChange={() => edge.set({ ...edge.how, hold: c.hold })} />
              <span>
                <span className="block leading-tight font-bold [font-stretch:84%]">{c.label}</span>
                <span className="block text-sm text-muted-foreground">{c.does}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {anyway && !hold && (
        <p className="font-semibold text-crimson-ink" role="status">
          This goes against what {me.name} stands for. The staff and the whole city will hear about it.
        </p>
      )}
    </>
  );
}
