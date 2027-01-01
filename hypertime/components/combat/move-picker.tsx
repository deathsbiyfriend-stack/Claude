"use client";
import { useState } from "react";
import { energyCost } from "@/lib/stats";
import { foresee, gives, pointless, reachOf, type Member, type Moving } from "@/lib/mending";
import { kindOf, twistOf } from "@/lib/support";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

/** Choosing a move, the same way in a boss fight and in a skirmish. Every number is the one the server will come to. */
export type Target = { id: string; result: string; disabled: string | null; /** It would do nothing for them. */ idle?: boolean; /** Something worth knowing before choosing them. */ note?: string; /** For an attack: whether they are on the same side as whoever makes it. */ friend?: boolean };
export type Move<A> = {
  key: string;
  label: string;
  detail: string;
  /** What it does, or null when that depends on who it is for. */
  result: string | null;
  disabled: string | null;
  /** Who it can be for. */
  on?: Target[];
  /** How many of them it is for. One, if it does not say. */
  choose?: number;
  /** It is for whoever makes the move as well. */
  besides?: boolean;
  /** Everybody it reaches by itself, where that is more than one. */
  reaches?: Target[];
  /** It needs words: the answer to the riddle. */
  words?: boolean;
  act: (on: string[], words: string) => A;
};
export type Group<A> = { title: string; moves: Move<A>[] };
export type Face = { characterId: string; name: string; portraitUrl: string | null };
export type Pack = { id: string; name: string; heal: number; quantity: number };

export const said = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");
export const option =
  "flex cursor-pointer items-center gap-3 rounded-md border border-input px-4 py-3 transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60";
export const shut = "cursor-not-allowed opacity-60 hover:bg-transparent";

/** A support move as something to choose, with what it would do for each of them. Whoever needs it most comes first. */
export function supportMove<A>(caster: Member, a: Moving, side: Member[], disabled: string | null, act: (on: string[]) => A): Move<A> {
  const { always, choose, from } = reachOf(caster, a, side);
  const alone = foresee(caster, a, side);
  const now = (m: Member, log = alone): Target => ({ id: m.characterId, result: log.stopped ? "Nothing" : (pointless(a, m) ?? gives(log, m.characterId)), disabled: null, idle: pointless(a, m) !== null });
  const need = [...from].sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp);
  const nobody = choose > 0 && always.length === 0;
  return {
    key: a.id,
    label: a.name,
    detail: said(kindOf(a.support.kind).label, `${energyCost(a, caster.weaknesses)} energy`, twistOf(a.support.twist)?.label, alone.stopped && `shut down by ${alone.stopped}`, alone.paid > 0 && `costs you ${alone.paid} HP`),
    result: alone.stopped ? "Nothing" : nobody ? null : gives(alone),
    disabled,
    ...(always.length > 1 && !alone.haven && { reaches: always.map((m) => now(m)) }),
    ...(choose > 0 && { choose, besides: !nobody, on: need.map((m) => ({ ...now(m, foresee(caster, a, side, [m.characterId])), disabled: choose === 1 && nobody ? pointless(a, m) : null })) }),
    act,
  };
}

/** What somebody has picked so far: a move, who it is for, and the words it needs. */
export function usePick<A>(moves: Move<A>[]) {
  const [key, setKey] = useState("");
  const [who, setWho] = useState<string[]>([]);
  const [words, setWords] = useState("");
  const move = moves.find((m) => m.key === key && !m.disabled) ?? moves.find((m) => !m.disabled) ?? null;
  const many = move?.choose ?? 1;
  const free = (move?.on ?? []).filter((t) => !t.disabled);
  // Whoever was chosen for the last move stays chosen, and the rest of the places go to the first ones there are.
  const on = [...who.flatMap((id) => free.find((t) => t.id === id) ?? []), ...free.filter((t) => !who.includes(t.id))].slice(0, many);
  const ready = move !== null && (!move.on || on.length === many) && (!move.words || words.trim() !== "");
  const turn = (id: string) => setWho([id, ...on.map((t) => t.id).filter((x) => x !== id)].slice(0, many));
  // Where it does nothing for whoever was chosen, the button says what it does for the rest of them.
  const felt = on.filter((t) => !t.idle);
  const result = move && (move.on && !(move.result && felt.length === 0) ? on.map((t) => t.result).join(" and ") : move.result);
  return { move, on, many, words, ready, setKey, turn, setWords, /** The move in a few words, for its button. */ text: move ? [move.label, result].filter(Boolean).join(": ") : null, action: () => move!.act(on.map((t) => t.id), words.trim()) };
}

const Who = ({ t, face }: { t: Target; face: Face | undefined }) => (
  <>
    <Portrait src={face?.portraitUrl} name={face?.name ?? ""} className="w-9" sizes="36px" />
    <span className="min-w-0">
      <span className="block font-semibold [overflow-wrap:anywhere]">
        {face?.name}
        {t.friend && <span className="font-normal text-crimson-ink"> (your own side)</span>}
      </span>
      <span className="num block text-sm text-muted-foreground">
        {t.disabled ?? t.result}
        {t.note && !t.disabled && `, ${t.note}`}
      </span>
    </span>
  </>
);

export function Moves<A>({ name, groups, pick, faces }: { name: string; groups: Group<A>[]; pick: ReturnType<typeof usePick<A>>; faces: Face[] }) {
  const { move, on, many } = pick;
  const face = (id: string) => faces.find((f) => f.characterId === id);
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <fieldset key={g.title}>
          <legend className="mb-1.5 text-sm font-bold text-muted-foreground">{g.title}</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {g.moves.map((m) => (
              <label key={m.key} className={cn(option, m.disabled && shut)}>
                <input type="radio" name={name} className="sr-only" checked={move?.key === m.key} disabled={Boolean(m.disabled)} onChange={() => pick.setKey(m.key)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg leading-tight font-bold [font-stretch:84%] [overflow-wrap:anywhere]">{m.label}</span>
                  <span className="block text-sm text-muted-foreground">{m.disabled ?? m.detail}</span>
                </span>
                {m.result && !m.disabled && <span className="num max-w-[45%] text-right font-extrabold">{m.result}</span>}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {move?.on && move.on.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 font-bold">{many > 1 ? `Choose ${many === 2 ? "two" : many}` : move.on.some((t) => t.friend !== undefined) ? "Who do you go for?" : move.besides ? "Who is it for, besides yourself?" : "Who is it for?"}</legend>
          <div className="flex flex-wrap gap-2">
            {move.on.map((t) => (
              <label key={t.id} className={cn(option, "gap-2.5 py-1.5 pr-4 pl-1.5", t.disabled && shut)}>
                <input type={many === 1 ? "radio" : "checkbox"} name={`${name}-on`} className="sr-only" checked={on.some((x) => x.id === t.id)} disabled={Boolean(t.disabled)} onChange={() => pick.turn(t.id)} />
                <Who t={t} face={face(t.id)} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {move?.reaches && (
        <div>
          <p className="mb-1.5 font-bold">It reaches</p>
          <ul className="flex flex-wrap gap-2">
            {move.reaches.map((t) => (
              <li key={t.id} className="flex items-center gap-2.5 rounded-md bg-well py-1.5 pr-4 pl-1.5">
                <Who t={t} face={face(t.id)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {move?.words && (
        <div className="max-w-lg space-y-1.5">
          <label htmlFor={`${name}-words`} className="font-bold">
            Your answer
          </label>
          <Input id={`${name}-words`} value={pick.words} onChange={(e) => pick.setWords(e.target.value)} maxLength={100} />
          <p className="text-sm text-muted-foreground">Capitals and full stops do not matter. Everybody can read what you answer.</p>
        </div>
      )}
    </div>
  );
}

/** Something that cannot be taken back, asked about twice. */
export function Sure({ label, question, yes, no, disabled, onYes }: { label: string; question: string; yes: string; no: string; disabled: boolean; onYes: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="font-semibold">{question}</p>
      <Button type="button" variant="destructive" size="sm" disabled={disabled} onClick={onYes}>
        {yes}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={() => setAsking(false)}>
        {no}
      </Button>
    </div>
  );
}
