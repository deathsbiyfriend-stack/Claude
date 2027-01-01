"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { isSupport } from "@/lib/stats";
import { foesOf, stuck, upNow, type Skirmish } from "@/lib/skirmish/engine";
import type { ActInput } from "@/lib/skirmish/schemas";
import { cn } from "@/lib/utils";
import { Portrait } from "../avatar";
import { Moves, option, shut, Sure, usePick, type Face, type Pack } from "../combat/move-picker";
import { EdgePanel, useEdge } from "../scale/edge";
import { FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { Button } from "../ui/button";
import { justText, useDraft, type Draft } from "../use-draft";
import { skirmishMoves } from "./moves";

type Props = { fightId: string; encounterId: string; battle: Skirmish; faces: Face[]; /** Everybody the viewer plays here. */ mine: string[]; packs: Pack[] };

/** Making a move. Somebody with more than one character here chooses whose it is first. */
export function SkirmishComposer({ fightId, encounterId, battle, faces, mine, packs }: Props) {
  const router = useRouter();
  const { run, pending, error } = useRequest();
  const [who, setWho] = useState("");
  const [kind] = useState(justText);
  const draft = useDraft(`fight:${encounterId}`, kind);
  const { s, names } = battle;
  const here = battle.fighters.filter((f) => mine.includes(f.characterId) && f.state !== "OUT");
  const up = upNow(battle).filter((f) => mine.includes(f.characterId));
  const me = up.find((f) => f.characterId === who) ?? up[0] ?? null;
  const foes = me ? foesOf(battle, me) : [];
  const edge = useEdge(me, foes);
  const groups = me ? skirmishMoves(battle, me, packs, edge.at) : [];
  const pick = usePick(groups.flatMap((g) => g.moves));
  if (here.length === 0) return null;

  const send = (characterId: string, action: ActInput["action"], from: Draft<{ text: string }> | null, done: string) =>
    run(async () => {
      const call = () => api<{ coins: number }>(`/api/skirmishes/${fightId}/act`, { json: { characterId, action, round: s.round, side: s.side, how: how && characterId === me?.characterId && action.type !== "yield" ? how : undefined, narration: from?.data.text ?? "" } satisfies ActInput });
      try {
        const { coins } = from ? await from.keeper.send(call) : await call();
        toast.success(done, coins > 0 ? { description: `Your writing earned ${coins} coins.` } : undefined);
      } finally {
        // Also when it was refused: then the page they are looking at is an old one.
        router.refresh();
      }
    });
  const giveUp = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {here.map((f) => (
        <Sure key={f.characterId} label={here.length > 1 ? `${f.name} gives up` : "Give up"} question={`${f.name} is out for good, and gets no coins if the others win.`} yes="Give up" no="Keep fighting" disabled={pending} onYes={() => send(f.characterId, { type: "yield" }, null, `${f.name} is out of the fight`)} />
      ))}
    </div>
  );

  if (!me) {
    const side = here[0].side;
    const held = here.filter((f) => f.state === "IN" && stuck(f) && f.moved < s.round);
    const down = here.every((f) => f.state === "DOWN");
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t p-5">
        <p className="min-w-0 flex-1 basis-64 text-muted-foreground">
          {down
            ? `${here.map((f) => f.name).join(" and ")} ${here.length === 1 ? "is" : "are"} down. Somebody on your side with a way to revive can bring them back, once.`
            : held.length > 0
              ? `${held.map((f) => f.name).join(" and ")} cannot move this round, unless somebody on your side cleanses them first.`
              : s.side === side
                ? "You have moved this round. Now it is up to the others on your side."
                : `It is ${names[s.side]}’s move. You will be told when it is your side’s turn again.`}
        </p>
        {giveUp}
        {error && <FormError>{error}</FormError>}
      </div>
    );
  }
  // Whom an attack is for. One that hits them all is weighed against each of them, and the choices are about the first.
  const action = pick.ready ? pick.action() : null;
  const attack = action?.type === "strike" || (action?.type === "ability" && me.abilities.some((a) => a.id === action.abilityId && !isSupport(a)));
  const meant = attack && action && "on" in action ? battle.fighters.find((f) => f.characterId === (Array.isArray(action.on) ? action.on[0] : action.on)) : null;
  const target = attack ? (meant ?? foes[0] ?? null) : null;
  const how = edge.send({ attack, target: meant ?? null });
  return (
    <div className="space-y-5 border-t p-5" data-testid="skirmish-composer">
      <div>
        <h3 className="text-xl">What does {me.name} do?</h3>
        <p className="mt-0.5 text-muted-foreground">One move, and then it is the other side’s turn. The numbers are exact.</p>
      </div>
      {up.length > 1 && (
        <fieldset>
          <legend className="mb-1.5 font-bold">Who moves now?</legend>
          <div className="flex flex-wrap gap-2">
            {up.map((f) => (
              <label key={f.characterId} className={cn(option, "gap-2.5 py-1.5 pr-4 pl-1.5", pending && shut)}>
                <input type="radio" name="skirmish-who" className="sr-only" checked={f === me} onChange={() => setWho(f.characterId)} />
                <Portrait src={faces.find((x) => x.characterId === f.characterId)?.portraitUrl} name={f.name} className="w-9" sizes="36px" />
                <span className="font-semibold">{f.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (pick.ready) void send(me.characterId, pick.action(), draft, "Your move is made");
        }}
      >
        <Moves name="skirmish-move" groups={groups} pick={pick} faces={faces} />
        <EdgePanel me={me} foes={foes} edge={edge} attack={attack} target={target} words={draft.data.text} />
        <WritingBox earns label="Write the moment (optional)" value={draft.data.text} onChange={(text) => draft.keeper.set({ text })} draft={draft} as={me.characterId} rows={5} placeholder={`What does ${me.name} do, and what does it cost them?`} />
        <FormError>{error}</FormError>
        <Button type="submit" variant="destructive" size="lg" disabled={pending || !pick.ready} className="max-w-full">
          <span className="truncate">{pending ? "One moment" : (pick.text ?? "Choose a move")}</span>
        </Button>
      </form>
      <div className="border-t pt-4">{giveUp}</div>
    </div>
  );
}
