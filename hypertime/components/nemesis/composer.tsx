"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { yetToMove, type Battle } from "@/lib/nemesis/engine";
import type { ActInput } from "@/lib/nemesis/schemas";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { justText, useDraft, type Draft } from "../use-draft";
import { answerMoves, bossMoves, heroMoves, type Group, type Move, type Pack } from "./moves";

type Face = { characterId: string; name: string; portraitUrl: string | null };
type Seen = Pick<ActInput, "round" | "side" | "narration">;
const option =
  "flex cursor-pointer items-center gap-3 rounded-md border border-input px-4 py-3 transition-colors hover:bg-accent has-checked:border-gold has-checked:bg-accent has-checked:shadow-[inset_0_0_0_1px_var(--gold)] has-focus-visible:ring-3 has-focus-visible:ring-ring/60";
const shut = "cursor-not-allowed opacity-60 hover:bg-transparent";

/** What somebody has picked so far: a move, who it is for, and the words it needs. */
function usePick<A>(moves: Move<A>[]) {
  const [key, setKey] = useState("");
  const [who, setWho] = useState("");
  const [words, setWords] = useState("");
  const move = moves.find((m) => m.key === key && !m.disabled) ?? moves.find((m) => !m.disabled) ?? null;
  const on = move?.on ? (move.on.find((t) => t.id === who && !t.disabled) ?? move.on.find((t) => !t.disabled) ?? null) : null;
  const ready = move !== null && (!move.on || on !== null) && (!move.words || words.trim() !== "");
  return { move, on, words, ready, setKey, setWho, setWords, action: () => move!.act(on?.id ?? "", words.trim()) };
}

function Moves<A>({ name, groups, pick, faces }: { name: string; groups: Group<A>[]; pick: ReturnType<typeof usePick<A>>; faces: Face[] }) {
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <fieldset key={g.title}>
          <legend className="mb-1.5 text-sm font-bold text-muted-foreground">{g.title}</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {g.moves.map((m) => (
              <label key={m.key} className={cn(option, m.disabled && shut)}>
                <input type="radio" name={name} className="sr-only" checked={pick.move?.key === m.key} disabled={Boolean(m.disabled)} onChange={() => pick.setKey(m.key)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-lg leading-tight font-bold [font-stretch:84%] [overflow-wrap:anywhere]">{m.label}</span>
                  <span className="block text-sm text-muted-foreground">{m.disabled ?? m.detail}</span>
                </span>
                {m.result && <span className="num text-right font-extrabold">{m.result}</span>}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {pick.move?.on && (
        <fieldset>
          <legend className="mb-1.5 font-bold">Who is it for?</legend>
          <div className="flex flex-wrap gap-2">
            {pick.move.on.map((t) => {
              const face = faces.find((f) => f.characterId === t.id);
              return (
                <label key={t.id} className={cn(option, "gap-2.5 py-1.5 pr-4 pl-1.5", t.disabled && shut)}>
                  <input type="radio" name={`${name}-on`} className="sr-only" checked={pick.on?.id === t.id} disabled={Boolean(t.disabled)} onChange={() => pick.setWho(t.id)} />
                  <Portrait src={face?.portraitUrl} name={face?.name ?? ""} className="w-9" sizes="36px" />
                  <span className="min-w-0">
                    <span className="block font-semibold [overflow-wrap:anywhere]">{face?.name}</span>
                    <span className="num block text-sm text-muted-foreground">{t.disabled ?? t.result}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {pick.move?.words && (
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

/** Sends a move, and says what the writing with it earned. Whatever was written stays if the server says no. */
function useAct(fightId: string, seen: { round: number; side: Battle["s"]["side"] }) {
  const router = useRouter();
  const request = useRequest();
  const send = (input: object, draft: Draft<{ text: string }> | null, done: string) =>
    request.run(async () => {
      const call = () => api<{ coins: number }>(`/api/nemesis/fights/${fightId}/act`, { json: { ...input, ...seen, narration: draft?.data.text ?? "" } satisfies Seen });
      try {
        const { coins } = draft ? await draft.keeper.send(call) : await call();
        toast.success(done, coins > 0 ? { description: `Your writing earned ${coins} coins.` } : undefined);
      } finally {
        // Also when it was refused: then the page they are looking at is an old one.
        router.refresh();
      }
    });
  return { ...request, send };
}

/** Something that cannot be taken back, asked about twice. */
function Sure({ label, question, yes, no, disabled, onYes }: { label: string; question: string; yes: string; no: string; disabled: boolean; onYes: () => void }) {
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

type Common = { fightId: string; encounterId: string; battle: Battle; faces: Face[] };
const Frame = ({ title, note, children, testid }: { title: string; note?: ReactNode; children: ReactNode; testid: string }) => (
  <div className="space-y-5 border-t p-5" data-testid={testid}>
    <div>
      <h3 className="text-xl">{title}</h3>
      {note && <p className="mt-0.5 text-muted-foreground">{note}</p>}
    </div>
    {children}
  </div>
);

export function HeroComposer({ fightId, encounterId, battle, faces, characterId, packs }: Common & { characterId: string; packs: Pack[] }) {
  const hero = battle.heroes.find((h) => h.characterId === characterId);
  const groups = hero ? heroMoves(battle, hero, packs) : [];
  const pick = usePick(groups.flatMap((g) => g.moves));
  const [kind] = useState(justText);
  const draft = useDraft(`fight:${encounterId}`, kind);
  const { send, pending, error } = useAct(fightId, battle.s);
  if (!hero || hero.state === "OUT") return null;
  const mine = battle.s.side === "HEROES" && hero.moved < battle.s.round && hero.state === "IN";
  const leave = <Sure label="Leave the fight" question={`${hero.name} leaves, and cannot come back.`} yes="Leave" no="Stay" disabled={pending} onYes={() => send({ as: "hero", characterId, action: { type: "leave" } }, null, "You are out of the fight")} />;
  if (!mine) {
    const others = yetToMove(battle).map((h) => h.name);
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t p-5">
        <p className="min-w-0 flex-1 basis-64 text-muted-foreground">
          {hero.state === "DOWN" ? `${hero.name} is down.${hero.helped ? " The others go on without them." : " Somebody can help them up, once."}` : battle.s.side === "NEMESIS" ? `You have moved. Now it is ${battle.boss.name}’s turn, and you will be told when it is yours again.` : `You have moved. Still to go: ${others.join(", ")}.`}
        </p>
        {leave}
        {error && <FormError>{error}</FormError>}
      </div>
    );
  }
  return (
    <Frame title={`What does ${hero.name} do?`} note="Everybody moves in whatever order they like. The numbers are exact." testid="hero-composer">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (pick.ready) void send({ as: "hero", characterId, action: pick.action() }, draft, "Your move is made");
        }}
      >
        <Moves name="hero-move" groups={groups} pick={pick} faces={faces} />
        <WritingBox earns label="Write the moment (optional)" value={draft.data.text} onChange={(text) => draft.keeper.set({ text })} draft={draft} as={characterId} rows={5} placeholder={`What does ${hero.name} do, and what does it cost them?`} />
        <FormError>{error}</FormError>
        <Button type="submit" variant="destructive" size="lg" disabled={pending || !pick.ready} className="max-w-full">
          <span className="truncate">{pending ? "One moment" : pick.move ? [pick.move.label, pick.on?.result ?? pick.move.result].filter(Boolean).join(": ") : "Choose a move"}</span>
        </Button>
      </form>
      <div className="border-t pt-4">{leave}</div>
    </Frame>
  );
}

/** For whoever plays the Nemesis: their own turn, or an answer while the heroes are moving. */
export function NemesisComposer({ fightId, encounterId, battle, faces, nemesisId }: Common & { nemesisId: string }) {
  const { s, boss, file } = battle;
  const own = s.side === "NEMESIS";
  const groups: Group<unknown>[] = own ? bossMoves(battle) : [{ title: s.points === 1 ? "1 legendary point left" : `${s.points} legendary points left`, moves: answerMoves(battle) }];
  const pick = usePick(groups.flatMap((g) => g.moves));
  const [kind] = useState(justText);
  const draft = useDraft(`fight:${encounterId}`, kind);
  const { send, pending, error } = useAct(fightId, s);
  const next = file.phases[s.phase + 1];
  const waiting = yetToMove(battle).map((h) => h.name);

  if (!own && (!s.open || s.points === 0))
    return (
      <p className="border-t p-5 text-muted-foreground">
        {s.points === 0 ? "Your legendary points are spent. They come back after your next turn." : "Once one of them has moved, you can answer with a legendary move."} Still to go: {waiting.join(", ")}.
      </p>
    );
  return (
    <Frame
      title={own ? `Your turn as ${boss.name}` : `Answer them as ${boss.name}?`}
      note={own ? "One move, and then it is up to the heroes again. The numbers are exact." : `You may, and you do not have to. It costs points instead of energy, and it is not your turn. Still to go: ${waiting.join(", ")}.`}
      testid={own ? "nemesis-composer" : "legendary-composer"}
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (pick.ready) void send({ as: own ? "nemesis" : "legendary", action: pick.action() }, draft, own ? "Your turn is played" : "You answered them");
        }}
      >
        <Moves name="nemesis-move" groups={groups} pick={pick} faces={faces} />
        <WritingBox earns label="Write the moment (optional)" value={draft.data.text} onChange={(text) => draft.keeper.set({ text })} draft={draft} as={nemesisId} rows={5} placeholder={`What does ${boss.name} do, and what do they say while they do it?`} />
        <FormError>{error}</FormError>
        <Button type="submit" variant="destructive" size="lg" disabled={pending || !pick.ready} className="max-w-full">
          <span className="truncate">{pending ? "One moment" : pick.move ? [pick.move.label, pick.on ? `${pick.on.result} damage` : pick.move.result].filter(Boolean).join(": ") : "Nothing left to use"}</span>
        </Button>
      </form>
      {own && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
          {next && (
            <Sure
              label={`Begin “${next.name}” now`}
              question="It begins early. That does not take your turn, and there is no way back."
              yes="Begin it"
              no="Wait"
              disabled={pending}
              onYes={() => send({ as: "phase" }, draft, `${next.name} has begun`)}
            />
          )}
          <Sure label="Slip away" question={`${boss.name} gets out, and nobody wins.${boss.hp < boss.maxHp / 2 ? " They were losing, so the heroes still get half of their coins." : ""}`} yes="Slip away" no="Keep fighting" disabled={pending} onYes={() => send({ as: "retreat" }, draft, `${boss.name} got away`)} />
        </div>
      )}
    </Frame>
  );
}
