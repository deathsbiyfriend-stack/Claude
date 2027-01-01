"use client";
import { useRef, useState } from "react";
import { ATTRIBUTE_KEYS, ATTRIBUTE_LIST, type AttributeKey, type StatBlock } from "@/lib/attributes";
import { priceAtRank } from "@/lib/pricing";
import { calculateTotal, getNextRank, getRank, trainingProblem } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "../animated-number";
import { Portrait } from "../avatar";
import { rankUpSpot } from "../characters/rank-up";
import { Coin } from "../coins";
import { RankBadge } from "../rank-badge";
import { useRanks } from "../ranks-context";
import { Button } from "../ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { BuyButton } from "./buy-button";
import { StrengthNote } from "./strength-note";

export type Trainee = { id: string; name: string; portraitUrl: string | null; stats: StatBlock; fighting: boolean };

/** Choose who trains and what goes up, then buy. The numbers move as soon as the server says yes. */
export function TrainingButton({ item, coins, characters, token }: { item: { id: string; name: string; cost: number; value: number }; coins: number; characters: Trainee[]; /** What a rank-up starts at, and how many of them they already hold. Null when the page has none to offer. */ token: { cost: number; held: number } | null }) {
  const ranks = useRanks();
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(characters[0]?.id ?? "");
  const [attribute, setAttribute] = useState<AttributeKey>("strength");
  const onwards = useRef<string | null>(null);
  const character = characters.find((c) => c.id === who) ?? characters[0];
  if (!character) return <p className="text-sm text-muted-foreground">Needs an approved character</p>;
  const after = { ...character.stats, [attribute]: character.stats[attribute] + item.value };
  const total = calculateTotal(character.stats);
  const problem = character.fighting ? `${character.name} has to finish their fight first` : trainingProblem(character.name, total, item.value, ranks);
  const next = getNextRank(total, ranks);
  const max = Math.max(...ATTRIBUTE_KEYS.map((k) => character.stats[k])) + item.value;

  return (
    <>
      <BuyButton item={item} coins={Infinity} onOpen={() => setOpen(true)} from />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="sm:max-w-xl"
          onCloseAutoFocus={(e) => {
            const card = onwards.current && document.getElementById(onwards.current);
            onwards.current = null;
            if (!card) return;
            e.preventDefault();
            card.scrollIntoView({ block: "center" });
            card.focus({ preventScroll: true });
          }}
        >
          <DialogTitle className="text-2xl">{item.name}</DialogTitle>
          <DialogDescription>Adds {item.value} to one attribute, straight away. It costs more for higher ranks.</DialogDescription>
          {characters.length > 1 && (
            <fieldset>
              <legend className="mb-2 font-bold">Who is training?</legend>
              <div className="flex flex-wrap gap-2">
                {characters.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-md border border-input py-1.5 pr-4 pl-1.5 font-semibold hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
                    <input type="radio" name="trainee" className="sr-only" checked={c.id === character.id} onChange={() => setWho(c.id)} />
                    <Portrait src={c.portraitUrl} name={c.name} className="w-8" sizes="32px" />
                    {c.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <fieldset>
            <legend className="mb-2 font-bold">What goes up?</legend>
            <div className="space-y-1.5">
              {ATTRIBUTE_LIST.map(({ key, label, color }) => {
                const on = attribute === key;
                return (
                  <label key={key} className="grid cursor-pointer grid-cols-[7rem_1fr_4.5rem] items-center gap-3 rounded-md border border-transparent px-3 py-1.5 hover:bg-accent has-checked:border-gold has-checked:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/60">
                    <input type="radio" name="attribute" className="sr-only" checked={on} onChange={() => setAttribute(key)} />
                    <span className="font-semibold">{label}</span>
                    <span className="relative h-3 overflow-hidden bg-foreground/12">
                      <span className="absolute inset-y-0 left-0 bg-gold transition-[width]" style={{ width: `${((character.stats[key] + (on ? item.value : 0)) / max) * 100}%` }} />
                      <span className="absolute inset-y-0 left-0 transition-[width]" style={{ width: `${(character.stats[key] / max) * 100}%`, background: color }} />
                    </span>
                    <span className="num text-right font-extrabold">
                      <AnimatedNumber value={character.stats[key]} />
                      <span className={cn("ml-1.5 text-gold-ink", !on && "invisible")}>+{item.value}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
            {problem ? (
              <>
                <p className="flex-1 basis-64 font-semibold">{problem}.</p>
                {next && token && !character.fighting && (
                  <Button
                    variant="gold"
                    onClick={() => {
                      onwards.current = rankUpSpot(character.id);
                      setOpen(false);
                    }}
                  >
                    Rank up to {next.rankName}
                    {token.held === 0 && (
                      <span className="num flex items-center gap-1.5">
                        <Coin />
                        {priceAtRank(token.cost, getRank(total, ranks).order).toLocaleString("en-US")}
                      </span>
                    )}
                  </Button>
                )}
              </>
            ) : (
              <>
                <p className="flex items-center gap-3">
                  <span className="num font-bold">{calculateTotal(after)} points</span>
                  <RankBadge rank={getRank(calculateTotal(after), ranks).rankName} />
                </p>
                <BuyButton item={{ ...item, cost: priceAtRank(item.cost, getRank(total, ranks).order) }} coins={coins} body={{ characterId: character.id, attribute }} />
              </>
            )}
          </div>
          {!problem && <StrengthNote className="text-sm text-muted-foreground" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
