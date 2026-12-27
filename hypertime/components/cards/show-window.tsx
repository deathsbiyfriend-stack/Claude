"use client";
import { Check, Lock } from "lucide-react";
import { useState } from "react";
import { tierName } from "@/lib/boosters/perks";
import { PARTS, PART_KEYS, piecesAtRank, piecesLent, pieceOf, type Part } from "@/lib/cards/catalog";
import type { Design } from "@/lib/cards/design";
import type { CardView } from "@/lib/cards/view";
import { cn } from "@/lib/utils";
import { BoosterMark } from "../boosters/mark";
import { useRanks } from "../ranks-context";
import { BuyButton } from "../shop/buy-button";
import { Button } from "../ui/button";
import Link from "../link";
import { PieceSample } from "./sample";

export type OnSale = { id: string; name: string; cost: number; part: Part; key: string; owned: boolean; /** What everybody else pays, when that is more. */ full?: number; /** The day it opens to everybody, for a piece that boosters get first. */ early?: string };

/** The decorations in the shop, shown on one of your own characters. Everything a rank or a boost brings is listed too, so nobody buys towards it. */
export function CardWindow({ items, view, design, coins, studio, boosting }: { items: OnSale[]; view: CardView; design: Design; coins: number | null; /** Where this character's card is designed. */ studio: string | null; boosting: { tier: number; topTier: number } }) {
  const ranks = useRanks();
  const [part, setPart] = useState<Part>("frame");
  const [playing, setPlaying] = useState<string | null>(null);
  const play = (key: string) => setPlaying((now) => (now === key ? null : key));
  const earned = ranks.flatMap((r) => piecesAtRank(r.order).filter((p) => p.part === part).map((piece) => ({ piece, rank: r.rankName, have: view.rank.order >= r.order })));
  const lent = piecesLent(boosting.topTier).filter((p) => p.part === part);
  return (
    <div>
      <div role="group" aria-label="Kinds of decoration" className="mb-5 flex flex-wrap gap-2">
        {PART_KEYS.map((p) => (
          <Button key={p} type="button" variant={p === part ? "default" : "outline"} aria-pressed={p === part} onClick={() => setPart(p)}>
            {PARTS[p].many}
          </Button>
        ))}
      </div>
      {(part === "aura" || part === "hover") && <p className="mb-3 text-muted-foreground">Press one to see it move.</p>}
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        {items
          .filter((i) => i.part === part)
          .map((i) => {
            const piece = pieceOf(i.part, i.key)!;
            return (
              <li key={i.id} className="flex min-w-0 flex-col">
                <Window part={i.part} piece={i.key} name={piece.name} view={view} design={design} on={playing === i.key} onPlay={play} />
                <h3 className="mt-2 text-lg leading-tight">{piece.name}</h3>
                <p className="flex-1 text-sm text-muted-foreground">{piece.about}</p>
                <p className="mb-3 text-sm font-semibold text-gold-ink empty:mb-1">{[i.early && `Boosters first, until ${i.early}`, !i.owned && i.full && `Half of ${i.full}`].filter(Boolean).join(". ")}</p>
                {i.owned ? (
                  <p className="flex h-10 items-center gap-1.5 font-bold">
                    <Check className="size-5 text-good" aria-hidden /> Yours
                  </p>
                ) : coins === null ? (
                  <p className="num flex h-10 items-center font-bold">{i.cost} coins</p>
                ) : (
                  <BuyButton item={i} coins={coins} className="w-full" />
                )}
              </li>
            );
          })}
        {earned.map(({ piece, rank, have }) => (
          <li key={piece.sku} className="flex min-w-0 flex-col">
            <Window part={part} piece={piece.key} name={piece.name} view={view} design={design} on={playing === piece.key} onPlay={play} />
            <h3 className="mt-2 text-lg leading-tight">{piece.name}</h3>
            <p className="mb-3 flex-1 text-sm text-muted-foreground">{piece.about}</p>
            <p className={cn("flex min-h-10 items-center gap-1.5 leading-tight font-bold", !have && "text-muted-foreground")}>
              {have ? <Check className="size-5 shrink-0 text-good" aria-hidden /> : <Lock className="size-4 shrink-0" aria-hidden />} Comes with {rank}
            </p>
          </li>
        ))}
        {lent.map((piece) => (
          <li key={piece.sku} className="flex min-w-0 flex-col">
            <Window part={part} piece={piece.key} name={piece.name} view={view} design={design} on={playing === piece.key} onPlay={play} />
            <h3 className="mt-2 text-lg leading-tight">{piece.name}</h3>
            <p className="mb-3 flex-1 text-sm text-muted-foreground">{piece.about}</p>
            <p className={cn("flex min-h-10 items-center gap-1.5 leading-tight font-bold", boosting.tier < piece.booster! && "text-muted-foreground")}>
              {boosting.tier >= piece.booster! ? <Check className="size-5 shrink-0 text-good" aria-hidden /> : <BoosterMark tier={piece.booster!} />}
              <Link href="/boost" className="inline-link">
                Lent to a Booster {tierName(piece.booster!)}
              </Link>
            </p>
          </li>
        ))}
      </ul>
      {studio && (
        <Button asChild variant="outline" className="mt-6">
          <Link href={studio}>Try them all on {view.alias || view.name}</Link>
        </Button>
      )}
    </div>
  );
}

/** One decoration on display. The ones that move start when they are pressed, or when a pointer is over them. */
function Window({ part, piece, name, view, design, on, onPlay }: { part: Part; piece: string; name: string; view: CardView; design: Design; on: boolean; onPlay: (key: string) => void }) {
  const sample = <PieceSample part={part} piece={piece} view={view} design={design} on={on} />;
  if (part !== "aura" && part !== "hover") return <div className="hc-window bg-card">{sample}</div>;
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? "Stop" : "Play"} ${name}`} onClick={() => onPlay(piece)} className="hc-window bg-card outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
      {sample}
    </button>
  );
}
