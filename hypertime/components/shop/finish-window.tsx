import { Check } from "lucide-react";
import type { CoverView } from "@/lib/comics/covers";
import type { Finish } from "@/lib/comics/finishes";
import { ComicCover } from "../comics/cover";
import { BuyButton } from "./buy-button";

/** The finishes in the shop, each on a real cover: your own if you have one. */
export function FinishWindow({ items, coins, sample }: { items: { id: string; name: string; cost: number; finish: Finish; owned: boolean }[]; coins: number | null; sample: { cover: CoverView | null; title: string } }) {
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-9 lg:grid-cols-4">
      {items.map((i) => (
        <li key={i.id} className="flex min-w-0 flex-col items-center gap-3 text-center">
          <ComicCover cover={sample.cover} title={sample.title} finish={i.finish.key} sizes="(min-width: 1024px) 260px, 45vw" className="max-w-52 shadow-lg" />
          <div className="flex-1">
            <h3 className="text-xl leading-tight">{i.finish.name}</h3>
            <p className="mt-0.5 text-sm text-balance text-muted-foreground">{i.finish.about}</p>
          </div>
          {i.owned ? (
            <p className="flex h-10 items-center gap-1.5 font-bold">
              <Check className="size-5 text-good" aria-hidden /> Yours
            </p>
          ) : coins === null ? (
            <p className="num flex h-10 items-center font-bold">{i.cost} coins</p>
          ) : (
            <BuyButton item={i} coins={coins} />
          )}
        </li>
      ))}
    </ul>
  );
}
