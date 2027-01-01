"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, useRequest } from "@/lib/client";
import { sizeOf } from "@/lib/scale/gap";
import { isSupport } from "@/lib/stats";
import { ready, standing, yetToMove, type Battle } from "@/lib/nemesis/engine";
import type { ActInput } from "@/lib/nemesis/schemas";
import { Moves, Sure, usePick, type Face, type Group, type Pack } from "../combat/move-picker";
import { EdgePanel, useEdge } from "../scale/edge";
import { FormError } from "../field";
import { WritingBox } from "../forum/writing-box";
import { Button } from "../ui/button";
import { justText, useDraft, type Draft } from "../use-draft";
import { answerMoves, bossMoves, heroMoves } from "./moves";

type Seen = Pick<ActInput, "round" | "side" | "narration">;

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
  const edge = useEdge(hero ?? null, [battle.boss]);
  const groups = hero ? heroMoves(battle, hero, packs, edge.at) : [];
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
  const chosen = pick.ready ? pick.action() : null;
  const attack = chosen?.type === "strike" || (chosen?.type === "ability" && hero.abilities.some((a) => a.id === chosen.abilityId && !isSupport(a)));
  const boss = ready(battle.boss, hero);
  return (
    <Frame title={`What does ${hero.name} do?`} note="Everybody moves in whatever order they like. The numbers are exact." testid="hero-composer">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (pick.ready) void send({ as: "hero", characterId, action: pick.action(), how: edge.send({ attack, target: attack ? boss : null }) }, draft, "Your move is made");
        }}
      >
        <Moves name="hero-move" groups={groups} pick={pick} faces={faces} />
        <EdgePanel me={hero} foes={[boss]} edge={edge} attack={attack} target={attack ? boss : null} words={draft.data.text} />
        <WritingBox earns label="Write the moment (optional)" value={draft.data.text} onChange={(text) => draft.keeper.set({ text })} draft={draft} as={characterId} rows={5} placeholder={`What does ${hero.name} do, and what does it cost them?`} />
        <FormError>{error}</FormError>
        <Button type="submit" variant="destructive" size="lg" disabled={pending || !pick.ready} className="max-w-full">
          <span className="truncate">{pending ? "One moment" : (pick.text ?? "Choose a move")}</span>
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
  const edge = useEdge(boss, []);
  const groups: Group<unknown>[] = own ? bossMoves(battle, edge.at) : [{ title: s.points === 1 ? "1 legendary point left" : `${s.points} legendary points left`, moves: answerMoves(battle, edge.at) }];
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
  // The choice to hold back is about whoever it is for, and about the smallest of them when it hits them all.
  const chosen = pick.ready ? (pick.action() as { type: string; on?: string }) : null;
  const up = standing(battle);
  const attack = chosen !== null && ["strike", "ability", "release"].includes(chosen.type);
  const target = attack ? (up.find((h) => h.characterId === chosen.on) ?? [...up].sort((a, b) => sizeOf(a) - sizeOf(b))[0] ?? null) : null;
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
          if (pick.ready) void send({ as: own ? "nemesis" : "legendary", action: pick.action(), how: edge.send({ attack, target }) }, draft, own ? "Your turn is played" : "You answered them");
        }}
      >
        <Moves name="nemesis-move" groups={groups} pick={pick} faces={faces} />
        <EdgePanel me={boss} foes={[]} edge={edge} attack={attack} target={target} words="" />
        <WritingBox earns label="Write the moment (optional)" value={draft.data.text} onChange={(text) => draft.keeper.set({ text })} draft={draft} as={nemesisId} rows={5} placeholder={`What does ${boss.name} do, and what do they say while they do it?`} />
        <FormError>{error}</FormError>
        <Button type="submit" variant="destructive" size="lg" disabled={pending || !pick.ready} className="max-w-full">
          <span className="truncate">{pending ? "One moment" : (pick.text ?? "Nothing left to use")}</span>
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
