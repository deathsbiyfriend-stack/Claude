"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { CardLive, CardView } from "@/lib/cards/view";

type Cards = { cards: Record<string, CardView>; live: Record<string, CardLive> };
const CardsContext = createContext<Cards>({ cards: {}, live: {} });

/** Every card on the page, sent once however many posts use it. `live` has whoever is in a fight right now. */
export function CardsProvider({ cards, live, children }: Cards & { children: ReactNode }) {
  const value = useMemo(() => ({ cards, live }), [cards, live]);
  return <CardsContext.Provider value={value}>{children}</CardsContext.Provider>;
}
export function useCard(id: string) {
  const { cards, live } = useContext(CardsContext);
  return { view: cards[id] as CardView | undefined, live: live[id] ?? null };
}
