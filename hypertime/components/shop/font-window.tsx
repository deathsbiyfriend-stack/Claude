"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { fontOf, type FontKey } from "@/lib/fonts";
import { FontName } from "../forum/writing-menus";
import { Input } from "../ui/input";
import { BuyButton } from "./buy-button";

/** The fonts in the shop, each writing whatever somebody types at the top. */
export function FontWindow({ items, coins }: { items: { id: string; name: string; cost: number; font: FontKey; owned: boolean }[]; coins: number | null }) {
  const [words, setWords] = useState("");
  return (
    <div>
      <label htmlFor="font-words" className="mb-1.5 block font-bold">
        See your own words in them
      </label>
      <Input id="font-words" value={words} maxLength={60} placeholder="Up, up and away" onChange={(e) => setWords(e.target.value)} className="mb-6 h-12 max-w-xl !text-lg" />
      <ul className="grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => {
          const { name, about } = fontOf(i.font)!;
          return (
            <li key={i.id} className="flex min-w-0 flex-col">
              <p className="flex min-h-28 items-center justify-center overflow-hidden rounded-md bg-card px-4 py-5 text-center text-2xl [overflow-wrap:anywhere]">
                <FontName font={i.font}>{words.trim() || "Up, up and away"}</FontName>
              </p>
              <div className="mt-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-lg leading-tight">{name}</h3>
                  <p className="text-sm text-muted-foreground">{about}</p>
                </div>
                {i.owned ? (
                  <p className="flex h-10 shrink-0 items-center gap-1.5 font-bold">
                    <Check className="size-5 text-good" aria-hidden /> Yours
                  </p>
                ) : coins === null ? (
                  <p className="num shrink-0 font-bold">{i.cost} coins</p>
                ) : (
                  <BuyButton item={i} coins={coins} className="shrink-0" />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
