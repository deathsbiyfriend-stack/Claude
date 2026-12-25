"use client";
import { createContext, useContext } from "react";
import type { Rank } from "@/lib/stats";

const RanksContext = createContext<Rank[]>([]);
export const RanksProvider = RanksContext.Provider;
export const useRanks = () => useContext(RanksContext);
