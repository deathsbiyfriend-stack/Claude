"use client";
import { createContext, useContext } from "react";
import type { Split } from "@/lib/boosters/purse";
import type { Viewer } from "@/lib/roles";

/** The signed-in player, as the server saw them when this page rendered. Null for guests. */
export type ClientViewer = Pick<Viewer, "id" | "username" | "role" | "coins" | "avatarUrl" | "settings"> & { /** How many of their coins were earned and how many came with a boost, if they have both kinds. */ split: Split | null };

const ViewerContext = createContext<ClientViewer | null>(null);
export const ViewerProvider = ViewerContext.Provider;
export const useViewer = () => useContext(ViewerContext);
