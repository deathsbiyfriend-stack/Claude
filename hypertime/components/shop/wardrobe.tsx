"use client";
import { useState } from "react";
import Link from "@/components/link";
import { cn } from "@/lib/utils";
import { CosmeticPreview, Figure, toLoadout, type Slot } from "../cosmetics";
import { Button } from "../ui/button";
import { BuyButton } from "./buy-button";

export type WardrobeItem = { id: string; name: string; type: Slot; cost: number; design: Record<string, string>; owned: boolean };
const RAILS: { type: Slot; label: string }[] = [
  { type: "OUTFIT", label: "Outfits" },
  { type: "EMBLEM", label: "Emblems" },
  { type: "WEAPON", label: "Weapons" },
];

/** Press anything on the rails to try it on the figure before paying for it. */
export function Wardrobe({ items, coins }: { items: WardrobeItem[]; coins: number | null }) {
  const [worn, setWorn] = useState<Partial<Record<Slot, WardrobeItem>>>(() => ({ OUTFIT: items.find((i) => i.type === "OUTFIT"), EMBLEM: items.find((i) => i.type === "EMBLEM") }));
  const trying = RAILS.flatMap(({ type }) => worn[type] ?? []);

  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="flex justify-center overflow-hidden rounded-md bg-well px-6 pt-8">
          <Figure loadout={toLoadout(trying.map((i) => ({ type: i.type, item: i })))} className="h-auto w-48 lg:w-56" />
        </div>
        <ul className="mt-3 space-y-1.5" aria-label="Trying on" aria-live="polite">
          {trying.map((i) => (
            <li key={i.type} className="flex min-h-10 items-center justify-between gap-3">
              <span className="font-semibold">{i.name}</span>
              {i.owned ? <span className="text-sm text-muted-foreground">Owned</span> : coins !== null && <BuyButton item={i} coins={coins} />}
            </li>
          ))}
        </ul>
        {coins === null && (
          <Button asChild variant="gold" className="mt-3 w-full">
            <Link href="/login?next=/shop">Sign in to buy</Link>
          </Button>
        )}
      </div>
      <div className="space-y-9">
        {RAILS.map(({ type, label }) => (
          <div key={type}>
            <h3 className="mb-3 text-2xl">{label}</h3>
            <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-5">
              {items
                .filter((i) => i.type === type)
                .map((i) => {
                  const on = worn[type]?.id === i.id;
                  return (
                    <li key={i.id}>
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => setWorn((w) => ({ ...w, [type]: on ? undefined : i }))}
                        className={cn("flex h-full w-full flex-col items-center rounded-md border-2 border-transparent bg-card px-3 pt-4 pb-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/60", on && "border-gold bg-accent")}
                      >
                        <CosmeticPreview type={type} design={i.design} className="h-24 w-auto" />
                        <span className="mt-2.5 leading-tight font-bold">{i.name}</span>
                        <span className="num mt-0.5 text-sm text-muted-foreground">{i.owned ? "Owned" : `${i.cost} coins`}</span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
